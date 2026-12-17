// A small Lottie animation from src/lottie (made by tools/build_lottie.py). The player and
// the animation download only when one is first shown, so they add nothing to the first load.
// Decorative only: hidden from screen readers, and not drawn at all with reduced motion.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useReducedMotion } from 'motion/react'

// the player on lottie-web's SVG-only "light" build (about half the size); if it can't load, show nothing
const Player = lazy(() => import('./lottiePlayer').catch(() => ({ default: () => null })))
const FILES = import.meta.glob('./lottie/*.json', { import: 'default' })

export default function Lottie({ name, loop = false, size = 160, className = '', style }) {
  const reduce = useReducedMotion()
  const [data, setData] = useState(null)
  useEffect(() => {
    if (reduce) return
    let on = true
    FILES[`./lottie/${name}.json`]?.().then(d => on && setData(d)).catch(() => {})
    return () => { on = false }
  }, [name, reduce])
  // lottie-web writes into the data it plays, so each player gets its own copy.
  // A JSON copy, not structuredClone: that is missing on older phones (iOS before 15.4).
  const own = useMemo(() => data && JSON.parse(JSON.stringify(data)), [data])
  if (reduce || !own) return null
  return (
    <Suspense fallback={null}>
      <Player src={own} loop={loop} autoplay aria-hidden="true"
        className={`lottie ${className}`} style={{ width: size, height: size, ...style }}
        rendererSettings={{ preserveAspectRatio: 'xMidYMid meet' }} />
    </Suspense>
  )
}

// Fetch the player early (e.g. when the last review card is showing)
export const preloadLottie = () => { import('./lottiePlayer').catch(() => {}) }
