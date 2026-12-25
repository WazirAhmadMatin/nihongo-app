// The celebration on a finished lesson (fireworks) or a very good quiz (light trails that write a kanji), on strong phones;
// the paper confetti everywhere else (and whenever the show can't start quickly).
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Confetti } from '../quiz/Reveal'
import { canFireworks, canLights, markSlow, strike } from './capable'
import './fx.css'

const PATIENCE = 1800          // ms to wait for the download before confetti takes over
const MOST = 14                // strokes that still read as a kanji at this size
const SHOWS = {
  fireworks: () => import('./fireworks').then(m => m.playFireworks),
  lights: () => import('./lightTrails').then(m => m.playLights),
}

// Fetch the show ahead of time, so it starts at once when the last answer is in
export function warmFireworks() { if (canFireworks()) SHOWS.fireworks().catch(() => {}) }
export function warmLights() { if (canLights()) SHOWS.lights().catch(() => {}) }

// Where the lights go: 合 on the cat's picture, which has no text to cross out, and the medal at the top of the tree
function aimAt() {
  const at = el => { const r = el?.getBoundingClientRect(); return r?.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined }
  const picture = document.querySelector('.reveal-hero')
  return { sign: at(picture), room: picture?.offsetHeight, star: at(document.querySelector('.ticket-medal')) }
}

// A kanji the learner has just got right, its strokes in order; none (or a slow network): the lights write 合
const strokesFor = ch => {
  const hex = ch?.codePointAt(0).toString(16).padStart(5, '0')
  return Promise.race([
    hex ? fetch(`/kanji/${hex}.json`).then(r => (r.ok ? r.json() : null)).then(d => d?.s) : null,
    new Promise(r => setTimeout(r, 500)),
  ]).then(s => (s?.length <= MOST ? s : undefined)).catch(() => {})
}

// kanji: the one to write; streak: days in a row, more and brighter lights up to a month
export default function BigWin({ count, show = 'fireworks', kanji, streak = 0 }) {
  const [mode, setMode] = useState(() => ((show === 'lights' ? canLights() : canFireworks()) ? 'show' : 'paper'))
  const host = useRef(null)
  useEffect(() => {
    if (mode !== 'show') return
    let gone = false, started = false, stop
    const paper = () => { if (!gone && !started) setMode('paper') }
    const late = setTimeout(paper, PATIENCE)
    Promise.all([SHOWS[show](), show === 'lights' ? strokesFor(kanji) : null]).then(async ([play, strokes]) => {
      if (gone) return
      stop = await play(host.current, {
        aim: show === 'lights' ? aimAt : undefined, strokes: strokes || undefined, power: Math.min(1, streak / 30),
        dark: document.documentElement.dataset.theme === 'dark',
        onEnd: () => { if (!gone && started) setMode('done') },
        onSlow: () => { if (show === 'lights') strike(); else markSlow(); started = false; paper() },
      })
      if (gone) { stop(); return }
      started = true
      clearTimeout(late)
      window.addEventListener('pointerdown', stop, { once: true })     // any tap ends the show, and still does its job
    }).catch(paper)
    return () => { gone = true; clearTimeout(late); if (stop) { window.removeEventListener('pointerdown', stop); stop() } }
  }, [mode, show])
  useLayoutEffect(() => {                                   // a new medal waits until the show is over (badges/BadgePopup.jsx)
    if (mode !== 'show') return
    document.body.classList.add('winning')
    return () => document.body.classList.remove('winning')
  }, [mode])
  if (mode === 'done') return null
  if (mode === 'paper') return <Confetti count={count} />
  // on the body, because blending only reaches what is painted in the same layer
  return createPortal(<div className="fireworks" ref={host} aria-hidden="true" />, document.body)
}
