// Play a word's natural-voice clip (the word, then its example) — the same clips the channel posts.
// The clips are Ogg Opus on GitHub; a phone that can't play Ogg simply gets no button.
import { useEffect, useState } from 'react'
import Icon from './Icon'
import { track } from './track'

const URL = 'https://raw.githubusercontent.com/WazirAhmadMatin/nihongo-app/main/backend/data/audio/'
const CAN = (() => { try { return !!new Audio().canPlayType('audio/ogg; codecs=opus') } catch { return false } })()
let player = null
let listeners = new Set()
let playingId = null
const tell = () => listeners.forEach(f => f(playingId))

function play(id) {
  if (!player) {
    player = new Audio()
    player.onended = player.onerror = player.onpause = () => { playingId = null; tell() }
  }
  if (playingId === id) { player.pause(); return }
  player.src = `${URL}${id}.ogg`
  playingId = id; tell()
  player.play().catch(() => { playingId = null; tell() })
  track('voice', id.slice(0, 2))
}

export default function WordVoice({ word, label = 'Listen' }) {
  const [on, setOn] = useState(playingId)
  useEffect(() => { listeners.add(setOn); return () => { listeners.delete(setOn) } }, [])
  if (!CAN || !word || word.custom || !/^N[1-5]-\d+$/.test(word.id || '')) return null
  return (
    <button type="button" className={`word-voice ${on === word.id ? 'is-on' : ''}`} aria-label={label} data-track="voice"
      onClick={e => { e.stopPropagation(); play(word.id) }}>
      <Icon name="sound" size={18} />
    </button>
  )
}

export function stopVoice() { player?.pause() }
