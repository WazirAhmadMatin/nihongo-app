// Sounds of the alphabet course: natural-voice clips (tools/build_voices_sbv2.py --levels kana) in
// /kana_audio, listed in clips.json. A lesson loads all its clips before it starts (preload), so every
// sound plays the moment it is tapped. Until a clip exists, the phone's own Japanese voice reads it.
import { useEffect, useState } from 'react'
import { onStopSounds } from '../sounds'

let clips = null
let loading = null
export function loadClips() {
  if (clips) return Promise.resolve(clips)
  loading = loading || fetch('/kana_audio/clips.json').then(r => (r.ok ? r.json() : [])).catch(() => [])
    .then(l => { clips = new Set(l); return clips })
  return loading
}

export function useKanaAudio() {
  const [ready, setReady] = useState(!!clips)
  useEffect(() => { loadClips().then(() => setReady(true)) }, [])
  return ready
}

// ── Preloading: each clip once, kept in memory as a blob URL ───────────────────
const ready = new Map()          // id → blob URL
const pending = new Map()        // id → promise

function fetchClip(id) {
  if (ready.has(id)) return Promise.resolve()
  if (!pending.has(id)) {
    pending.set(id, fetch(`/kana_audio/${id}.m4a`).then(r => (r.ok ? r.blob() : null)).then(b => {
      if (b) ready.set(id, URL.createObjectURL(b))
    }).catch(() => {}).finally(() => pending.delete(id)))
  }
  return pending.get(id)
}

// Load these clips (a few at a time); onProgress(0..1). Resolves when all are in, or failed.
export async function preload(ids, onProgress) {
  await loadClips()
  const list = [...new Set(ids.filter(id => id && clips.has(id) && !ready.has(id)))]
  if (!list.length) { onProgress?.(1); return }
  let done = 0
  const queue = [...list]
  const worker = async () => {
    while (queue.length) {
      await fetchClip(queue.shift())
      onProgress?.(++done / list.length)
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
}

export const idsOf = items => items.flatMap(it => [it.snd, it.wsnd])

// ── Playing ────────────────────────────────────────────────────────────────────
let player = null
let speaking = null
const listeners = new Set()
const tell = id => { speaking = id; listeners.forEach(f => f(id)) }

function getPlayer() {
  if (!player) {
    player = new Audio()
    player.preload = 'auto'
    player.onended = player.onpause = () => tell(null)
  }
  return player
}

// Phones only let a page play sound after a tap: call this from a tap (Start) so later
// automatic sounds (a new kana appearing) play too.
export function unlock() {
  const p = getPlayer()
  try {
    p.muted = true
    const src = ready.values().next().value || 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
    p.src = src
    const done = () => { if (p.src === src) p.pause(); p.muted = false }
    p.play().then(done, done)
  } catch { /* nothing to unlock */ }
  try { window.speechSynthesis?.speak(new SpeechSynthesisUtterance('')) } catch { /* no speech */ }
}

function speakText(text, id) {
  try {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'ja-JP'; u.rate = 0.8
    u.onend = u.onerror = () => tell(null)
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u)
    tell(id)
  } catch { tell(null) }
}

// Play a clip by id, or say the text when there is no clip
let request = 0   // a clip that fails after a newer tap or a stop must not fall back to speech
export function play(id, text) {
  if (!id && !text) return
  const me = ++request
  try { window.speechSynthesis?.cancel() } catch { /* none */ }
  const p = getPlayer()
  p.pause()
  const src = id && (ready.get(id) || (clips?.has(id) ? `/kana_audio/${id}.m4a` : null))
  if (src) {
    p.muted = false
    p.onerror = () => { if (me === request && text) speakText(text, id) }
    p.src = src
    p.currentTime = 0
    tell(id)
    p.play().catch(() => { if (me !== request) return; if (text) speakText(text, id); else tell(null) })
    if (!ready.has(id)) fetchClip(id)
  } else if (text) speakText(text, id || text)
}

export function stop() { request++; player?.pause(); try { window.speechSynthesis?.cancel() } catch { /* none */ } tell(null) }

onStopSounds(stop)

export function usePlaying() {
  const [id, setId] = useState(speaking)
  useEffect(() => { listeners.add(setId); return () => { listeners.delete(setId) } }, [])
  return id
}

// what to say for an item: its own sound (っ and ー have none: say the word instead)
export const sayItem = it => play(it.snd || it.wsnd, it.snd ? it.k : it.word.w)
export const sayWord = it => play(it.wsnd, it.word.w)
