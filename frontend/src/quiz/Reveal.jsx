// Small pieces for the animated results reveal: confetti and a counting number.
// Plain CSS animation (see .rv / .confetti in index.css), so nothing extra to download.
import { useEffect, useState } from 'react'

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

const COLORS = ['#3f7fe8', '#f5c84c', '#e35d6a', '#3fbf7f', '#a66cf0', '#f08a5d']

// One burst of confetti over the whole screen, then it removes itself.
export function Confetti({ count = 42 }) {
  const [on, setOn] = useState(!reduced())
  const [pieces] = useState(() => Array.from({ length: count }, (_, i) => ({
    x: Math.random() * 100,                       // start, % of screen width
    drift: (Math.random() - .5) * 120,            // px sideways while falling
    delay: Math.random() * .5,
    dur: 2 + Math.random() * 1.4,
    rot: (Math.random() < .5 ? -1 : 1) * (360 + Math.random() * 540),
    w: 6 + Math.random() * 6,
    round: i % 4 === 0,
    color: COLORS[i % COLORS.length],
  })))
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setOn(false), 4200)
    return () => clearTimeout(t)
  }, [on])
  if (!on) return null
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{
          left: `${p.x}%`, width: p.w, height: p.round ? p.w : p.w * .45, background: p.color,
          borderRadius: p.round ? '50%' : 2,
          '--drift': `${p.drift}px`, '--rot': `${p.rot}deg`,
          animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`,
        }} />
      ))}
    </div>
  )
}

// Counts from 0 up to `value` after `delay` ms. `format` turns the number into text (e.g. Persian digits).
export function CountUp({ value, delay = 0, ms = 750, format = String }) {
  const [n, setN] = useState(reduced() ? value : 0)
  useEffect(() => {
    if (reduced() || !value) { setN(value); return }
    let raf, start
    const tick = now => {
      start ??= now
      const p = Math.min(1, (now - start) / ms)
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))))   // ease-out
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    const t = setTimeout(() => { raf = requestAnimationFrame(tick) }, delay)
    return () => { clearTimeout(t); cancelAnimationFrame(raf) }
  }, [value, delay, ms])
  return <>{format(n)}</>
}
