// Sentences read aloud, one or a whole page in a row: natural clips in /grammar_audio (tools/build_voices_sbv2.py
// --levels grammar), or the phone's own Japanese voice where a sentence has no clip yet.
import { useEffect, useRef, useState } from 'react'
import { onStopSounds } from '../sounds'

const pause = text => Math.min(4500, 1500 + 45 * text.length)   // after a sentence: time to read its meaning
let clips = null
const loadClips = () => (clips = clips || fetch('/grammar_audio/clips.json').then(r => (r.ok ? r.json() : [])).catch(() => []).then(l => new Set(l)))
const synth = () => window.speechSynthesis
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

// now: the place in the list being read, or null. can: there is something to hear on this phone.
export function useVoice() {
  const [now, setNow] = useState(null)
  const [can, setCan] = useState('speechSynthesis' in window)
  const run = useRef(0)                                     // a newer tap ends the older reading
  const player = useRef(null)
  const timer = useRef(0)

  function hush() {
    run.current += 1
    clearTimeout(timer.current)
    player.current?.pause()
    try { synth()?.cancel() } catch { /* no speech */ }
  }
  const stop = () => { hush(); setNow(null) }

  async function play(items, from = 0, to = items.length - 1, read = '') {   // read: the language of the meanings
    hush()
    const me = run.current
    const p = player.current = player.current || new Audio()
    p.onended = p.onerror = null
    p.src = SILENCE; p.play().catch(() => {})               // inside the tap, so later sentences may start by themselves
    const have = await loadClips()
    const say = k => {
      if (me !== run.current) return
      setNow(k)
      let over = false
      const done = () => {
        if (over || me !== run.current) return
        over = true
        if (k < to) timer.current = setTimeout(() => say(k + 1), pause(items[k][read] || '')); else setNow(null)
      }
      const speak = () => {
        if (!synth()) return done()
        const u = new SpeechSynthesisUtterance(items[k].jp)
        u.lang = 'ja-JP'; u.rate = 0.85; u.onend = u.onerror = done
        synth().speak(u)
      }
      if (!have.has(items[k].snd)) return speak()
      p.onended = done; p.onerror = () => { p.onerror = null; if (me === run.current) speak() }
      p.src = `/grammar_audio/${items[k].snd}.m4a`
      p.play().catch(e => { if (e.name === 'NotAllowedError' && me === run.current) stop() })
    }
    say(from)
  }

  useEffect(() => { loadClips().then(l => { if (l.size) setCan(true) }) }, [])
  useEffect(() => { const off = onStopSounds(stop); return () => { off(); hush() } }, [])
  return { now, can, play, stop }
}
