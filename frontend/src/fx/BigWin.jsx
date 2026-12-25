// The celebration on a finished lesson (fireworks) or a very good quiz (light trails that write 合), on strong phones;
// the paper confetti everywhere else (and whenever the show can't start quickly).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Confetti } from '../quiz/Reveal'
import { canFireworks, markSlow } from './capable'
import './fx.css'

const PATIENCE = 1800          // ms to wait for the download before confetti takes over
const SHOWS = {
  fireworks: () => import('./fireworks').then(m => m.playFireworks),
  lights: () => import('./lightTrails').then(m => m.playLights),
}

// Fetch the show ahead of time, so it starts at once when the last answer is in
export function warmFireworks() { if (canFireworks()) SHOWS.fireworks().catch(() => {}) }
export function warmLights() { if (canFireworks()) SHOWS.lights().catch(() => {}) }

// Where the lights go: 合 on the cat's picture, which has no text to cross out, and the medal at the top of the tree
function aimAt() {
  const at = el => { const r = el?.getBoundingClientRect(); return r?.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined }
  const picture = document.querySelector('.reveal-hero')
  return { sign: at(picture), room: picture?.offsetHeight, star: at(document.querySelector('.ticket-medal')) }
}

export default function BigWin({ count, show = 'fireworks' }) {
  const [mode, setMode] = useState(() => (canFireworks() ? 'show' : 'paper'))
  const host = useRef(null)
  useEffect(() => {
    if (mode !== 'show') return
    let gone = false, started = false, stop
    const paper = () => { if (!gone && !started) setMode('paper') }
    const late = setTimeout(paper, PATIENCE)
    SHOWS[show]().then(async play => {
      if (gone) return
      stop = await play(host.current, {
        aim: show === 'lights' ? aimAt() : undefined,
        dark: document.documentElement.dataset.theme === 'dark',
        onEnd: () => { if (!gone && started) setMode('done') },
        onSlow: () => { markSlow(); started = false; paper() },
      })
      if (gone) { stop(); return }
      started = true
      clearTimeout(late)
      window.addEventListener('pointerdown', stop, { once: true })     // any tap ends the show, and still does its job
    }).catch(paper)
    return () => { gone = true; clearTimeout(late); if (stop) { window.removeEventListener('pointerdown', stop); stop() } }
  }, [mode, show])
  if (mode === 'done') return null
  if (mode === 'paper') return <Confetti count={count} />
  // on the body, because blending only reaches what is painted in the same layer
  return createPortal(<div className="fireworks" ref={host} aria-hidden="true" />, document.body)
}
