// The 3D coin (medal3d.js) as a React component. The face is the badge drawing,
// rendered here through a portal into the element that the 3D scene shows.
// Falls back to the flat medal when WebGL isn't available.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { createMedal, webglAvailable } from './medal3d'
import { BadgeFace } from './BadgeArt'

export default function Medal3D({ id, tier = 'gold', level = 1, locked = false, size = 200, intro = true, label = '', fallback = null }) {
  const box = useRef(null)
  const face = useMemo(() => {
    const d = document.createElement('div')
    d.className = 'medal-face'
    return d
  }, [])
  const [failed, setFailed] = useState(() => !webglAvailable())

  useEffect(() => {
    if (failed || !box.current) return
    let medal
    try {
      medal = createMedal(box.current, { id, face, tier, level, locked, intro, size })
    } catch {
      setFailed(true)
      return
    }
    return () => medal.dispose()
  }, [failed])

  if (failed) return fallback
  return (
    <div ref={box} className="medal3d" style={{ width: size, height: size }} role="img" aria-label={label}>
      {createPortal(<BadgeFace id={id} tier={tier} level={level} locked={locked} />, face)}
    </div>
  )
}
