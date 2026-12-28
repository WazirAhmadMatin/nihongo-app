// Badge pictures: a medallion in the tier's colour with our cat's picture on its face.
import { OUTLINES, RIBBON_TAIL, FAMILY_RIBBON, BADGE_FAMILY, svgPath } from './frames'
import { usePhoto, hasPhoto } from './photos'
import pawIcon from '../art/icon_paw.webp?url'
import pillowIcon from '../art/icon_pillow.webp?url'

// the paw point coin and the Nap Day pillow (small icons from src/art)
const ICONS = { paw_points: pawIcon, nap_icon: pillowIcon }

const INK = '#3b2a1e', SAKURA = '#ff8fb5'

export const TIER_COLORS = {
  bronze: ['#c9834a', '#f7dcc3'],
  silver: ['#8f9bb3', '#e7ebf4'],
  gold:   ['#e7a91c', '#fff0c4'],
  sakura: ['#ec5f93', '#ffe0ec'],
}

// Just the drawing, without the medallion (quiz setup, small places).
export function Glyph({ id, size = 40 }) {
  if (ICONS[id]) return <img className="glyph" src={ICONS[id]} width={size} height={size} alt="" draggable={false} />
  return hasPhoto(id) ? <PhotoGlyph id={id} size={size} /> : null
}
function PhotoGlyph({ id, size }) {
  const photo = usePhoto(id)
  if (photo) return <img className="glyph glyph-photo" src={photo} width={size} height={size} alt="" draggable={false} />
  return <svg className="glyph glyph-photo" viewBox="12 11 76 76" width={size} height={size} aria-hidden="true"><Paw /></svg>
}

// What the disc shows while its picture is on the way: a paw, never an empty face
function Paw() {
  return (
    <g className="paw-wait" fill={INK} opacity=".22">
      <ellipse cx="50" cy="58" rx="13" ry="10.5" />
      <ellipse cx="33" cy="46" rx="5" ry="6.5" /><ellipse cx="43.5" cy="37" rx="5" ry="6.5" />
      <ellipse cx="56.5" cy="37" rx="5" ry="6.5" /><ellipse cx="67" cy="46" rx="5" ry="6.5" />
    </g>
  )
}

// Metal for each tier's frame: light, base, shadow, base, light (a polished band)
const METAL_STOPS = {
  bronze: ['#f6cfa4', '#d3874a', '#9c5a2b', '#c97a3e', '#f2c08f'],
  silver: ['#ffffff', '#c9d1de', '#8792a8', '#c3ccda', '#f3f6fb'],
  gold:   ['#fff3b8', '#f2b630', '#b87a0c', '#e9a81f', '#ffe9a0'],
  sakura: ['#ffe3ef', '#f27aa8', '#c2456f', '#ec6797', '#ffd3e4'],
}
const CX = 50, CY = 49, S = 47.5        // face centre; frame units → drawing units (face r = 0.8 → 38)
const outlineCache = {}
function outline(tier) {
  return outlineCache[tier] || (outlineCache[tier] = svgPath(OUTLINES[tier](), CX, CY, S))
}
const TAIL = svgPath(RIBBON_TAIL, CX, CY, S)
const TAIL_R = svgPath(RIBBON_TAIL.map(([x, y]) => [-x, y]), CX, CY, S)

function Gems({ tier }) {
  if (tier === 'gold') return (
    <g stroke={INK} strokeWidth="1.6" strokeLinejoin="round">
      <path className="m-gem" d="M50 -3 l5 6 -5 6 -5 -6 z" fill="#ff5d73" />
      <path className="m-gem g2" d="M34 1 l3.5 4.5 -3.5 4.5 -3.5 -4.5 z" fill="#5ab0ff" />
      <path className="m-gem g3" d="M66 1 l3.5 4.5 -3.5 4.5 -3.5 -4.5 z" fill="#46d49a" />
    </g>
  )
  if (tier === 'sakura') return (
    <g transform="translate(0 -12)">
      <path className="m-gem" d="M50 9 C47 4 40 4 40.5 10 C41 14 50 19 50 19 C50 19 59 14 59.5 10 C60 4 53 4 50 9 Z"
        fill="#ff4f8b" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
    </g>
  )
  if (tier === 'silver') return (
    <path className="m-gem" d="M50 -2 l2.6 5.4 5.9 .8 -4.3 4.1 1 5.8 -5.2 -2.8 -5.2 2.8 1 -5.8 -4.3 -4.1 5.9 -.8 z"
      fill="#bfe3ff" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
  )
  return null
}

// The medal: ribbon tails, a frame shaped by tier, the face with its drawing,
// a gloss, gems, and a shine that sweeps across. `locked` draws it faded with a lock.
export default function BadgeArt({ id, tier = 'bronze', size = 64, locked = false, level = 1, progress = 0, className = '' }) {
  const [, light] = TIER_COLORS[tier] || TIER_COLORS.bronze
  const metal = METAL_STOPS[tier] || METAL_STOPS.bronze
  const [ribbon, ribbonDark] = FAMILY_RIBBON[BADGE_FAMILY[id]] || FAMILY_RIBBON.streak
  const k = `${id}-${tier}`
  const photo = usePhoto(id)
  return (
    <svg className={`badge-art tier-${tier} ${locked ? 'is-locked' : ''} ${className}`} viewBox="-8 -10 116 132"
      data-medal={locked ? undefined : id} data-tier={tier} data-far={locked && progress ? progress : undefined}
      width={size} height={size * 132 / 116} aria-hidden="true">
      <defs>
        <radialGradient id={`bf-${k}`} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor={light} /><stop offset="1" stopColor={light} />
        </radialGradient>
        <linearGradient id={`bm-${k}`} x1="0" y1="0" x2="1" y2="1">
          {metal.map((c, i) => <stop key={i} offset={i / (metal.length - 1)} stopColor={c} />)}
        </linearGradient>
        <clipPath id={`bc-${k}`}><path d={outline(tier)} /></clipPath>
        <clipPath id={`bp-${k}`}><circle cx={CX} cy={CY} r="37" /></clipPath>
      </defs>

      {/* ribbon tails */}
      <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round">
        <path d={TAIL} fill={ribbon} />
        <path d={TAIL_R} fill={ribbon} />
        <path d={`M${CX - 0.24 * S} ${CY + 0.6 * S} L${CX - 0.29 * S} ${CY + 1.2 * S}`} stroke={ribbonDark} strokeWidth="3" opacity=".7" />
        <path d={`M${CX + 0.24 * S} ${CY + 0.6 * S} L${CX + 0.29 * S} ${CY + 1.2 * S}`} stroke={ribbonDark} strokeWidth="3" opacity=".7" />
      </g>

      {/* frame: shadow, polished metal, inner groove */}
      <path d={outline(tier)} fill={INK} transform="translate(0 3.5)" />
      <path d={outline(tier)} fill={`url(#bm-${k})`} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <g clipPath={`url(#bc-${k})`}>
        <rect className="m-shine" x="-30" y="-20" width="22" height="160" fill="#fff" opacity=".45" transform="rotate(25 50 50)" />
      </g>
      <circle cx={CX} cy={CY} r="42.5" fill="none" stroke={metal[2]} strokeWidth="3" opacity=".75" />
      {tier === 'bronze' && (
        <g fill={metal[0]} stroke={INK} strokeWidth=".8">
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * Math.PI * 2
            return <circle key={i} cx={CX + Math.cos(a) * 42.6} cy={CY + Math.sin(a) * 42.6} r="1.5" />
          })}
        </g>
      )}

      {/* face and drawing */}
      <circle cx={CX} cy={CY} r="38" fill={`url(#bf-${k})`} stroke={INK} strokeWidth="2.2" />
      {photo ? <image className="m-photo" href={photo} x={CX - 37} y={CY - 37} width="74" height="74" clipPath={`url(#bp-${k})`} preserveAspectRatio="xMidYMid slice" /> : <Paw />}
      {photo && <circle cx={CX} cy={CY} r="37.6" fill="none" stroke={INK} strokeWidth="2.2" />}
      <path d="M22 38 A30 30 0 0 1 46 15" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity={photo ? '.35' : '.55'} />

      <Gems tier={tier} />
      {tier === 'sakura' && !locked && <g fill="#fff" opacity=".9"><circle className="m-gem g2" cx="8" cy="20" r="2" /><circle className="m-gem g3" cx="94" cy="66" r="2" /></g>}

      {level > 1 && !locked && (
        <g>
          <circle cx="86" cy="86" r="12" fill={INK} />
          <text x="86" y="91" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="14" fill="#fff">{level}</text>
        </g>
      )}
      {locked && (
        <g transform="translate(84 84)">
          <circle r="13" fill={INK} />
          <rect x="-6" y="-2" width="12" height="9" rx="2" fill="#fff" />
          <path d="M-3.5 -2 v-3 a3.5 3.5 0 0 1 7 0 v3" fill="none" stroke="#fff" strokeWidth="2.2" />
        </g>
      )}
    </svg>
  )
}

// Only the inner disc of the medal (no rim): the face of the 3D coin.
export function BadgeFace({ id, tier = 'bronze', locked = false, level = 1 }) {
  const [, light] = TIER_COLORS[tier] || TIER_COLORS.bronze
  const gid = `bf-${id}-${tier}`
  const photo = usePhoto(id)
  return (
    <svg className={`badge-art ${locked ? 'is-locked' : ''}`} viewBox="12 11 76 76" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor={light} /><stop offset="1" stopColor={light} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="49" r="38" fill={`url(#${gid})`} />
      {photo ? <image className="m-photo" href={photo} x="12" y="11" width="76" height="76" preserveAspectRatio="xMidYMid slice" /> : <Paw />}
      {level > 1 && !locked && (
        <g>
          <circle cx="70" cy="70" r="8.6" fill={INK} />
          <text x="70" y="74" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="11" fill="#fff">{level}</text>
        </g>
      )}
      {locked && (
        <g transform="translate(72 72)">
          <circle r="10" fill={INK} />
          <rect x="-4.5" y="-1.5" width="9" height="7" rx="1.5" fill="#fff" />
          <path d="M-2.6 -1.5 v-2.3 a2.6 2.6 0 0 1 5.2 0 v2.3" fill="none" stroke="#fff" strokeWidth="1.7" />
        </g>
      )}
    </svg>
  )
}
