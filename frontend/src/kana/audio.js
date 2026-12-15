// Sounds of the alphabet course: natural-voice clips (tools/build_voices_sbv2.py --levels kana) in
// /kana_audio, listed in clips.json. Until a clip exists, the phone's own Japanese voice reads it.
import { useEffect, useState } from 'react'

let clips = null
let loading = null
function loadClips() {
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

let player = null
let speaking = null
const listeners = new Set()
const tell = id => { speaking = id; listeners.forEach(f => f(id)) }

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
export function play(id, text) {
  if (!id && !text) return
  try { window.speechSynthesis?.cancel() } catch { /* none */ }
  player?.pause()
  if (id && clips?.has(id)) {
    if (!player) {
      player = new Audio()
      player.onended = player.onpause = () => tell(null)
    }
    player.onerror = () => text && speakText(text, id)
    player.src = `/kana_audio/${id}.m4a`
    tell(id)
    player.play().catch(() => (text ? speakText(text, id) : tell(null)))
  } else if (text) speakText(text, id || text)
}

export function stop() { player?.pause(); try { window.speechSynthesis?.cancel() } catch { /* none */ } tell(null) }

export function usePlaying() {
  const [id, setId] = useState(speaking)
  useEffect(() => { listeners.add(setId); return () => { listeners.delete(setId) } }, [])
  return id
}

// what to say for an item: its own sound (っ and ー have none: say the word instead)
export const sayItem = it => play(it.snd, it.snd ? it.k : it.word.w)
export const sayWord = it => play(it.wsnd, it.word.w)
