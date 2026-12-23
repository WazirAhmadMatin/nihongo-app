// The 3D badge moment (celebrate3d.js) as a React component. It stays mounted while
// badges are queued: each new badge drops a new coin in front of the same cat.
import { useEffect, useRef } from 'react'
import { createCelebration } from './celebrate3d'
import { BadgeFace, badgePhoto } from './BadgeArt'
import { FAMILY_RIBBON, BADGE_FAMILY } from './frames'

// gold and pink badges get the "sit up and wave" ending, the rest a happy loaf
const ending = tier => (tier === 'gold' || tier === 'sakura' ? 'sit' : 'loaf')
export const sideLayout = () => window.innerWidth > window.innerHeight * 1.2

export default function Celebration({ id, tier, level = 1, onCard, onFail }) {
  const stage = useRef(null)
  const face = useRef(null)
  const cele = useRef(null)
  const cardCb = useRef(onCard)
  cardCb.current = onCard

  useEffect(() => {
    try {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      cele.current = createCelebration(stage.current, { reduced, layout: () => (sideLayout() ? 'side' : 'portrait'), onCard: () => cardCb.current?.(), onFail: () => onFail?.() })
    } catch {
      onFail?.()
    }
    return () => cele.current?.dispose()
  }, [])

  useEffect(() => {
    if (!cele.current) return
    const svgEl = face.current?.querySelector('svg')
    const svg = svgEl ? new XMLSerializer().serializeToString(svgEl) : ''
    cele.current.show({ svg, photo: badgePhoto(id), tier, ribbon: FAMILY_RIBBON[BADGE_FAMILY[id]] || FAMILY_RIBBON.streak, ending: ending(tier) })
  }, [id, level])

  return (
    <div className="cele-stage" ref={stage} onPointerDown={e => cele.current?.tap(e)} aria-hidden="true">
      <div ref={face} className="cele-face"><BadgeFace id={id} tier={tier} level={level} /></div>
    </div>
  )
}
