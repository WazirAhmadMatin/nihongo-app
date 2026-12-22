// Play a word's natural-voice clip — the same clips the channel posts.
// Each clip is the word, a pause, then its example sentence. split.json (tools/split_voices.py)
// says where the pause is, so the app can play just the word (part="word", the default) or
// just the sentence (part="sentence").
// Expressions (ids like P-0001) work the same way: the phrase, a pause, its dialogue.
// The clips are Ogg Opus on GitHub; a phone that can't play Ogg simply gets no button.
import { useEffect, useState } from 'react'
import Icon from './Icon'
import { track } from './track'
import { onStopSounds } from './sounds'

const DATA = 'https://raw.githubusercontent.com/WazirAhmadMatin/nihongo-app/main/backend/data/'
const isPhrase = id => id.startsWith('P-')
const folder = id => `${DATA}${isPhrase(id) ? 'phrase_audio' : 'audio'}/`
const CLIP = /^(N[1-5]|P)-\d+$/
export const CAN = (() => { try { return !!new Audio().canPlayType('audio/ogg; codecs=opus') } catch { return false } })()
let player = null
let listeners = new Set()
let playingKey = null
let stopAt = null
const splits = {}       // folder: { id: seconds }, once loaded
const splitsLoad = {}
let switching = 0      // pauses we made ourselves while moving to another clip
const tell = () => listeners.forEach(f => f(playingKey))

function loadSplits(id) {
  const f = folder(id)
  if (!splitsLoad[f]) {
    splitsLoad[f] = fetch(`${f}split.json`).then(r => (r.ok ? r.json() : {})).catch(() => ({}))
      .then(s => { splits[f] = s; tell(); return s })
  }
  return splitsLoad[f]
}

function stopped() { playingKey = null; stopAt = null; tell() }

// Stop the word on time: timeupdate alone can fire a quarter second late, so also check each frame.
function watch() {
  if (!player || stopAt == null || player.paused) return
  if (player.currentTime >= stopAt) { player.pause(); return }
  requestAnimationFrame(watch)
}

let request = 0        // each tap gets a number; a load that finishes after a newer tap (or a stop) is dropped
let waiting = null     // the 'loadedmetadata' handler of the clip still loading

export async function play(id, part) {
  const key = `${id}:${part}`
  const me = ++request
  if (!player) {
    player = new Audio()
    player.preload = 'auto'
    player.onended = player.onerror = stopped
    player.onpause = () => { if (switching) { switching--; return } stopped() }
    player.ontimeupdate = () => { if (stopAt != null && player.currentTime >= stopAt) player.pause() }
  }
  if (playingKey === key) { stopVoice(); return }
  if (waiting) { player.removeEventListener('loadedmetadata', waiting); waiting = null }
  if (playingKey && !player.paused) { switching++; player.pause() }
  const s = await loadSplits(id)
  if (me !== request) return                     // another tap, or the screen changed, while loading
  const at = s[id]
  if (part === 'sentence' && !at) return
  const src = `${folder(id)}${id}.ogg`
  playingKey = key; tell()
  if (player.src !== src) player.src = src
  const start = part === 'sentence' ? at : 0
  stopAt = part === 'word' && at ? at : null
  const go = () => {
    waiting = null
    if (me !== request) return
    try { player.currentTime = start } catch { /* not seekable yet */ }
    player.play().then(() => {
      if (me !== request) { player.pause(); return }   // stopped while the sound was still buffering
      if (stopAt != null) requestAnimationFrame(watch)
    }).catch(() => { if (me === request) { playingKey = null; tell() } })
  }
  if (player.readyState >= 1) go()
  else {
    waiting = go
    player.addEventListener('loadedmetadata', go, { once: true })
    player.load()
  }
  track('voice', `${id.slice(0, 2)}:${part}`)
}

/** part: "word" plays only the word; "sentence" plays only its example sentence. text: a pill with a label. */
export default function WordVoice({ word, label = 'Listen', part = 'word', text = null }) {
  const [on, setOn] = useState(playingKey)
  const [, setReady] = useState(false)
  const id = word?.id || ''
  useEffect(() => {
    listeners.add(setOn)
    let live = true
    if (part === 'sentence' && CLIP.test(id)) loadSplits(id).then(() => live && setReady(true))
    return () => { live = false; listeners.delete(setOn) }
  }, [part, id])
  if (!CAN || !word || word.custom || !CLIP.test(id)) return null
  if (part === 'sentence' && !splits[folder(id)]?.[id]) return null
  const key = `${word.id}:${part}`
  return (
    <button type="button" className={`word-voice ${part === 'sentence' ? 'is-sentence' : ''} ${text ? 'is-pill' : ''} ${on === key ? 'is-on' : ''}`}
      aria-label={label} data-track="voice"
      onClick={e => { e.stopPropagation(); play(word.id, part) }}>
      <Icon name="sound" size={part === 'sentence' && !text ? 16 : 18} />
      {text && <span>{text}</span>}
    </button>
  )
}

// Stop the clip that plays and the one still loading (the download is dropped too).
export function stopVoice() {
  request++
  if (!player) return
  if (waiting) { player.removeEventListener('loadedmetadata', waiting); waiting = null }
  if (!player.paused) player.pause()
  if (player.readyState < 3 && player.getAttribute('src')) { player.removeAttribute('src'); player.load() }
  stopped()
}
onStopSounds(stopVoice)
