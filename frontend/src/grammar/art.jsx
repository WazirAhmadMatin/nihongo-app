// What stands in the scenes of the played grammar lessons (data/grammar/scenes.txt): the places, black and
// white like the rest of a manga page, and the props, in colour. Our own drawings, 100 × 100 each.
import CatSprite from '../CatSprite'

const PLACES = Object.fromEntries(Object.entries(
  import.meta.glob('../assets/manga/*.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.split('/').pop().slice(0, -5), url]))

const INK = { stroke: '#111', strokeWidth: 2.6, strokeLinejoin: 'round', strokeLinecap: 'round' }
const THIN = { ...INK, strokeWidth: 1.8 }
const LINE = { ...INK, fill: 'none' }

const PROPS = {
  fish: <>
    <path d="M72 50l24-19q-6 19 0 38z" fill="#5aaaff" {...INK} /><path d="M35 30q12-12 27-5l-3 9z" fill="#5aaaff" {...INK} />
    <path d="M4 52Q18 28 44 30q22 2 32 20-12 21-33 22Q17 73 4 52z" fill="#8cc6ff" {...INK} />
    <path d="M6 54q18 9 39 8 18-2 30-11-12 20-33 21Q18 73 6 54z" fill="#e8f4ff" />
    <path d="M28 35q9 17 0 35M44 42q5 5 0 10M55 43q5 5 0 10" {...LINE} strokeWidth="1.8" />
    <circle cx="17" cy="47" r="4" fill="#fff" {...THIN} /><circle cx="17.6" cy="47" r="1.6" fill="#111" /></>,
  ramen: <>
    <path d="M36 28q-6-7 0-13t0-10M52 26q-6-7 0-13t0-10M68 28q-6-7 0-13t0-10" fill="none" stroke="#999" strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="50" cy="47" rx="45" ry="13" fill="#fff" {...INK} /><ellipse cx="50" cy="48" rx="38" ry="9.5" fill="#f3c46b" {...THIN} />
    <path d="M18 48q7-6 14 0t14 0 14 0 14 0M26 53q7-5 14 0t14 0 14 0" fill="none" stroke="#fff3cc" strokeWidth="3" />
    <circle cx="36" cy="45" r="7.5" fill="#fff" {...THIN} /><path d="M33.5 45a2.6 2.6 0 1 1 2.6 2.6" fill="none" stroke="#ef5f7a" strokeWidth="2" />
    <ellipse cx="62" cy="45" rx="9" ry="6" fill="#fff" {...THIN} /><circle cx="62" cy="45" r="3.4" fill="#f2a14f" />
    <path d="M5 49q4 36 30 41h30q26-5 30-41-45 23-90 0z" fill="#d9413f" {...INK} /><path d="M17 66q33 14 66 0" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="7 5" /></>,
  curry: <>
    <path d="M40 34q-5-6 0-12t0-9M58 34q-5-6 0-12t0-9" fill="none" stroke="#999" strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="50" cy="66" rx="46" ry="20" fill="#fff" {...INK} /><path d="M14 64q4-24 26-20 14 4 10 22-20 12-36-2z" fill="#fff" {...THIN} />
    <path d="M42 64q-4-22 18-20 26 2 26 18-4 16-26 16-16-2-18-14z" fill="#b8651b" {...THIN} />
    <path d="M56 54l8 4-6 5zM72 62l7 3-6 5z" fill="#ff9a3c" {...THIN} /><path d="M52 68l8 1-4 5z" fill="#f4d76b" {...THIN} /></>,
  cake: <>
    <path d="M12 52v28q38 14 76 0V52z" fill="#ffe9c7" {...INK} /><path d="M12 64q38 13 76 0v7q-38 13-76 0z" fill="#ff8fa3" />
    <ellipse cx="50" cy="50" rx="38" ry="13" fill="#fff" {...INK} /><path d="M12 52q5 14 12 5 6 13 14 3 6 13 13 2 7 11 13-2 7 11 12-3 8 9 12-5" fill="#fff" {...THIN} />
    <path d="M50 24q-15 2-11 15 5 9 11 10 6-1 11-10 4-13-11-15z" fill="#f0394d" {...INK} /><path d="M41 25q9 6 18 0-4-7-9-7t-9 7z" fill="#3fae5a" {...THIN} />
    <path d="M45 34v1M54 33v1M50 41v1" {...LINE} stroke="#ffd9a0" /></>,
  apple: <>
    <path d="M50 32Q32 20 18 34 6 54 22 78q14 16 28 8 14 8 28-8 16-24 4-44Q68 20 50 32z" fill="#ef4444" {...INK} />
    <path d="M50 32q-1-12 6-19" {...LINE} strokeWidth="3.4" /><path d="M56 20q10-12 24-7-8 14-24 7z" fill="#4cb563" {...THIN} />
    <path d="M25 44q3-9 11-9" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></>,
  milk: <>
    <path d="M28 36l10-18h30l8 18v54H28z" fill="#fff" {...INK} /><path d="M28 36h48M38 18v-8h30v8" fill="#fff" {...INK} />
    <path d="M28 52h48v24H28z" fill="#5aaaff" {...THIN} /><path d="M52 57q-8 0-8 7t8 7 8-7-8-7zM45 58l-2-4 5 2M59 58l2-4-5 2" fill="#fff" {...THIN} />
    <path d="M49 63v1M55 63v1M50 67q2 2 4 0" {...LINE} strokeWidth="1.6" /></>,
  umbrella: <>
    <path d="M50 14v64q0 12-10 12t-9-10" {...LINE} strokeWidth="3.6" />
    <path d="M6 52Q12 14 50 14t44 38q-7-7-14.500 0-7-7-15 0-7-7-14.500 0-7-7-15 0-7-7-14.500 0Q13 45 6 52z" fill="#f24b5b" {...INK} />
    <path d="M50 14Q36 28 35.500 52M50 14q14 14 14.500 38" {...LINE} strokeWidth="1.8" /></>,
  box: <>
    <path d="M12 40l38 12 38-12v40L50 94 12 80z" fill="#e0ab68" {...INK} /><path d="M12 40l38-13 38 13-38 12z" fill="#f2cb93" {...INK} /><path d="M50 52v42" {...LINE} />
    <path d="M31 33.500l38 12.500v12l-5-2.500-5 0.500V49L22 37" fill="#fff3d8" {...THIN} />
    <path d="M25 64q0-5 4.500-4 4 2 1.500 6-2 2-2 4M29 75v.5" {...LINE} strokeWidth="3" /></>,
  clock: <>
    <path d="M24 84l-7 9M76 84l7 9" {...LINE} strokeWidth="4" /><path d="M12 32q-4-16 12-18 8 0 11 6zM88 32q4-16-12-18-8 0-11 6z" fill="#ffd23f" {...INK} />
    <circle cx="50" cy="56" r="35" fill="#ff7a59" {...INK} /><circle cx="50" cy="56" r="27" fill="#fff" {...THIN} />
    <path d="M50 56V36M50 56V40" {...LINE} strokeWidth="4" /><path d="M50 32v2M50 78v2M26 56h2M72 56h2" {...LINE} /><circle cx="50" cy="56" r="3" fill="#111" /></>,
  moon: <path d="M62 12Q30 14 24 46q0 34 36 42 16 0 26-10-30 2-40-24-4-26 16-42z" fill="#ffe27a" {...INK} />,
  book: <>
    <path d="M50 28Q30 14 6 22v58q24-8 44 6z" fill="#fff" {...INK} /><path d="M50 28q20-14 44-6v58q-24-8-44 6z" fill="#fff" {...INK} />
    <path d="M14 34q14-3 27 4M14 46q14-3 27 4M14 58q14-3 27 4" {...LINE} strokeWidth="1.8" />
    <path d="M62 62q-3-16 2-18l3 6h8l3-6q5 2 2 18-9 7-18 0z" fill="#ffb25e" {...THIN} /><path d="M68 56v1M75 56v1" {...LINE} /></>,
  onigiri: <>
    <path d="M38 22q12-9 24 0 26 30 30 50 0 16-16 16H24Q8 88 8 72q4-20 30-50z" fill="#fff" {...INK} /><path d="M32 60h36v28H32z" fill="#26332c" {...THIN} />
    <path d="M38 36l3 2M58 34l3 2M50 44l3 1M26 58l3 1M74 58l2-2" {...LINE} stroke="#bbb" strokeWidth="2" /></>,
  peach: <>
    <path d="M10 80q10-7 20 0t20 0 20 0 20 0" {...LINE} stroke="#4aa3e0" strokeWidth="4" />
    <path d="M50 14Q10 26 12 56q4 24 38 28 34-4 38-28Q90 26 50 14z" fill="#ffb3bd" {...INK} /><path d="M50 14q-15 30 0 70" {...LINE} stroke="#e0607a" strokeWidth="2.4" />
    <path d="M50 16q10-14 28-8-4 16-28 8zM50 16q-10-14-28-8 4 16 28 8z" fill="#5fbf6b" {...THIN} /></>,
  snowman: <>
    <circle cx="50" cy="68" r="25" fill="#fff" {...INK} /><circle cx="50" cy="34" r="17" fill="#fff" {...INK} />
    <path d="M35 47q15 8 30 0l2 6q-17 8-34 0zM60 52l6 16 7-3-6-14" fill="#f24b5b" {...THIN} /><path d="M44 31v2M56 31v2" {...LINE} strokeWidth="4" /><path d="M50 36l10 3-10 2z" fill="#ff9a3c" {...THIN} />
    <path d="M34 22h32M39 22V8h22v14" fill="#333" {...INK} /><path d="M26 62L10 52M74 62l16-10" {...LINE} /></>,
  fuji: <>
    <path d="M2 88Q30 70 40 22h20q10 48 38 66z" fill="#6f8fd6" {...INK} /><path d="M40 22h20q3 16 9 28l-8-5-5 8-6-8-6 8-5-8-8 5q6-12 9-28z" fill="#fff" {...INK} />
    <circle cx="82" cy="22" r="10" fill="#ff7a59" {...THIN} /></>,
}

export const Prop = ({ name, className = '' }) => (
  <svg className={`mg-prop is-${name} ${className}`} viewBox="0 0 100 100" aria-hidden="true">{PROPS[name]}</svg>
)

// ── Places ────────────────────────────────────────────────────────────────────
const G = { stroke: '#222', strokeWidth: 2, fill: 'none', strokeLinejoin: 'round' }
const star = (x, y) => <circle key={x} cx={x} cy={y} r="1.6" fill="#fff" />
const STARS = [[24, 30], [70, 58], [118, 22], [160, 44], [214, 18], [262, 50], [300, 24], [338, 62], [44, 88], [196, 76]].map(([x, y]) => star(x, y))
const shelf = y => <g key={y}>
  {Array.from({ length: 30 }, (_, i) => { const h = 30 + ((i * 13) % 14); return <rect key={i} x={i * 12.2} y={y - h} width="10.5" height={h} fill={['#fff', '#ddd', '#bbb', '#eee', '#999'][(i * 7 + y) % 5]} stroke="#222" strokeWidth="1.4" /> })}
  <path d={`M0 ${y}h360v6H0z`} fill="#fff" stroke="#222" strokeWidth="2" /></g>
const DRAWN = {
  room: <><rect width="360" height="200" fill="#fff" /><path d="M0 148h360v52H0z" fill="#e4e4e4" /><path d="M0 148h360M40 200l30-52M130 200l12-52M220 200l-10-52M320 200l-30-52" {...G} />
    <path d="M118 26h108v78H118z" fill="#f2f2f2" {...G} /><path d="M172 26v78M118 65h108" {...G} /><path d="M106 18h30q2 50-16 92h-14zM238 18h-30q-2 50 16 92h14z" fill="#d5d5d5" {...G} />
    <path d="M282 60h52v88h-52zM282 88h52M282 116h52" fill="#fff" {...G} /><path d="M290 60V44h8v16M302 60V40h10v20M316 60l6-18 6 2-4 16" fill="#ccc" {...G} />
    <path d="M22 148v-30h44v30M44 118q-22-16-12-34 12 6 12 34 2-30 16-36 6 20-16 36" fill="#eee" {...G} /></>,
  library: <><rect width="360" height="200" fill="#fff" />{[52, 108, 164].map(shelf)}<path d="M0 170h360v30H0z" fill="#ddd" /></>,
  shop: <><rect width="360" height="200" fill="#fafafa" />
    <path d="M0 0h360v24q-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0-15 18-30 0z" fill="#ccc" {...G} />
    <path d="M0 92h360M0 98h360" {...G} />{Array.from({ length: 12 }, (_, i) => <g key={i}><path d={`M${8 + i * 30} 92v-22q7-10 14 0v22z`} fill={i % 3 ? '#fff' : '#bbb'} {...G} /><path d={`M${8 + i * 30} 78h14`} {...G} /></g>)}
    <path d="M0 140h360v60H0z" fill="#dcdcdc" {...G} /><path d="M0 152h360" {...G} /></>,
  sea: <><rect width="360" height="200" fill="#dff1ff" /><circle cx="300" cy="46" r="24" fill="#ffd23f" /><path d="M30 44q8-18 26-10 20-10 26 10zM180 30q6-14 20-8 16-8 22 8z" fill="#fff" stroke="#9cc6e4" strokeWidth="2" />
    <path d="M0 92h360v60H0z" fill="#4aa3e0" /><path d="M10 108q12-8 24 0t24 0M120 120q12-8 24 0t24 0 24 0M250 106q12-8 24 0t24 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    <path d="M0 148q30-10 60 0t60 0 60 0 60 0 60 0 60 0v52H0z" fill="#ffe9b8" stroke="#fff" strokeWidth="4" /></>,
  pond: <><rect width="360" height="200" fill="#f4f4f4" /><path d="M20 60V20M34 64V8M330 60V16M344 62V30" {...G} strokeWidth="5" stroke="#bbb" />
    <ellipse cx="180" cy="140" rx="172" ry="56" fill="#fff" {...G} strokeWidth="7" stroke="#888" /><ellipse cx="180" cy="142" rx="158" ry="46" fill="#d9d9d9" {...G} />
    {[[96, 126], [190, 156], [262, 122]].map(([x, y]) => <path key={x} d={`M${x} ${y}q14-14 32 0l12-8v16l-12-8q-18 14-32 0z`} fill="#fff" {...G} />)}
    <path d="M60 156q10-6 20 0M150 118q10-6 20 0M280 158q10-6 20 0" {...G} /></>,
  rain: <><rect width="360" height="200" fill="#dfe6ee" /><path d="M0 168h360v32H0z" fill="#b9c4d1" /><path d="M20 40q10-30 46-18 30-20 52 6 34-4 34 22H20zM210 34q10-24 40-14 26-14 44 6 30 0 30 20H210z" fill="#8e9bab" />
    <path d={Array.from({ length: 46 }, (_, i) => `M${(i * 53) % 370} ${(i * 37) % 170 + 20}l-5 16`).join('')} stroke="#4f86c6" strokeWidth="2.4" strokeLinecap="round" /></>,
  night: <><rect width="360" height="200" fill="#1b2136" />{STARS}<path d="M0 200v-34q50-22 100-8t110-6 150 4v44z" fill="#0c1020" /></>,
  fireworks: <><rect width="360" height="200" fill="#151a24" />
    {[[60, 82, 42, 14, '#ffd23f'], [304, 84, 46, 16, '#ff7a93'], [182, 104, 34, 12, '#5ee0cf']].map(([x, y, r, n, color]) => (
      <g key={x} stroke={color} strokeWidth="3" strokeLinecap="round">{Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
        return <path key={i} d={`M${x + c * r * .35} ${y + s * r * .35}L${x + c * r * .78} ${y + s * r * .78}M${x + c * r} ${y + s * r}h.1`} />
      })}</g>))}
    <path d="M0 200v-20q60-14 120-6t120-2 120 0v28z" fill="#05070b" /></>,
}

// Speed lines around the middle
const RAYS = Array.from({ length: 46 }, (_, i) => {
  const a = (i / 46) * Math.PI * 2 + (i % 3) * 0.03, w = 0.018 + (i % 4) * 0.008, r = 88 + ((i * 37) % 26)
  const at = (q, t, sx = 1, sy = 1) => `${(180 + Math.cos(t) * q * sx).toFixed(1)} ${(100 + Math.sin(t) * q * sy).toFixed(1)}`
  return `M${at(r, a, 1.25, 0.72)}L${at(420, a - w)}L${at(420, a + w)}Z`
}).join('')
DRAWN.rays = DRAWN.chat = <><rect width="360" height="200" fill="#fff" /><path d={RAYS} fill="#111" /></>

const NOREN = { ramen: 'らーめん', curry: 'カレー屋', tea: 'お茶どうぞ' }

// bg: "street", "shop", "noren tea" (a shop's curtain)… A place not drawn here is plain dotted paper
export function Place({ bg }) {
  const [name, sign] = bg.split(' ')
  if (PLACES[name]) return <img className="mg-place" src={PLACES[name]} alt="" />
  if (DRAWN[name]) return <svg className="mg-place" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">{DRAWN[name]}</svg>
  if (name === 'noren') return <div className="mg-noren jp" lang="ja" aria-hidden="true">{[...NOREN[NOREN[sign] ? sign : 'ramen']].map((c, i) => <b key={i}>{c}</b>)}</div>
  return null
}
export const isPhoto = bg => !!PLACES[bg.split(' ')[0]]

// How a scene ends: a place, who is there ([[who, sprite]…], the first one on the left) and maybe a prop
export const Ending = ({ x, size = 128 }) => <>
  <Place bg={x.bg} />
  {x.prop && <Prop name={x.prop} className={x.cats.length > 1 ? 'in-middle' : 'at-right'} />}
  {x.cats.map(([who, sprite], i) => <CatSprite key={who} name={sprite} size={size} className={`mg-cat is-${who} at-${i ? 'right' : 'left'}`} />)}
</>
