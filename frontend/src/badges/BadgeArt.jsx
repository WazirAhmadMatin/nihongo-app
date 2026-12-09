// Badge pictures: a medallion in the tier's colour with a small drawing in the
// cat's own style (same ink and fur colours as quiz/Cat.jsx). All original art.
import { OUTLINES, RIBBON_TAIL, FAMILY_RIBBON, BADGE_FAMILY, svgPath } from './frames'
import { SCENES } from './scenes'
import { SCENES3 } from './scenes3'
import { SCENES4 } from './scenes4'

// The pictures drawn for each badge (tools/cut_badges.py cuts them from the Nano Banana sheets);
// the hand-drawn SVG scenes below stay as the fallback for a badge without one.
const PHOTOS = Object.fromEntries(Object.entries(
  import.meta.glob('./art/*.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.slice(6, -5), url]))
PHOTOS.levels_open = PHOTOS.grad_n3          // the "level opened" moment wears the graduate cap
// level medals share three pictures; the level is written on the medal (LEVEL_MEDAL)
for (const lv of ['n5', 'n4', 'n3', 'n2', 'n1']) {
  PHOTOS[`${lv}_words`] = PHOTOS.word_collector
  PHOTOS[`${lv}_ace`] = PHOTOS.perfect_pounce
  PHOTOS[`${lv}_allround`] = PHOTOS.four_seasons
}
const LEVEL_MEDAL = /^(n[1-5])_(words|ace|allround)$/
export const badgePhoto = id => PHOTOS[id] || null

const INK = '#3b2a1e', FUR = '#f2b36b', PINK = '#f29aa4', WHITE = '#fffefb'
const FLAME = '#ff8a3d', FLAME2 = '#ffd166', SKY = '#6fb7f2', MINT = '#3cc08f', GOLD = '#f5c84c', SAKURA = '#ff8fb5'

export const TIER_COLORS = {
  bronze: ['#c9834a', '#f7dcc3'],
  silver: ['#8f9bb3', '#e7ebf4'],
  gold:   ['#e7a91c', '#fff0c4'],
  sakura: ['#ec5f93', '#ffe0ec'],
}

const ink = { fill: 'none', stroke: INK, strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' }

// A small cat head centred at (x, y); s scales it. Spots turn it into a cheetah.
function Head({ x = 50, y = 56, s = 1, fur = FUR, eyes = 'open', spots = false, tears = false, ears = 'cat' }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {ears === 'cat' ? (
        <>
          <path d="M-21 -4 L-17 -27 L-4 -15 Z M21 -4 L17 -27 L4 -15 Z" fill={fur} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M-16 -10 L-14.5 -21 L-8 -15 Z M16 -10 L14.5 -21 L8 -15 Z" fill={PINK} />
        </>
      ) : (
        <g fill={fur} stroke={INK} strokeWidth="2.6">
          <circle cx="-22" cy="-6" r="14" /><circle cx="22" cy="-6" r="14" />
          <circle cx="-22" cy="-6" r="8" fill={PINK} stroke="none" /><circle cx="22" cy="-6" r="8" fill={PINK} stroke="none" />
        </g>
      )}
      <ellipse cx="0" cy="0" rx="22" ry="17.5" fill={fur} stroke={INK} strokeWidth="2.6" />
      {spots && <g fill="#8a5a2b"><circle cx="-12" cy="-9" r="1.8" /><circle cx="-5" cy="-12" r="1.6" /><circle cx="6" cy="-12" r="1.6" /><circle cx="13" cy="-8" r="1.8" /><circle cx="-15" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" /></g>}
      {tears && <path d="M-9 3 q-2 6 -4 10 M9 3 q2 6 4 10" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" />}
      {eyes === 'happy'
        ? <path d="M-12 -1 q4 -5 8 0 M4 -1 q4 -5 8 0" {...ink} strokeWidth="2.4" />
        : eyes === 'closed'
          ? <path d="M-12 -1 q4 3.5 8 0 M4 -1 q4 3.5 8 0" {...ink} strokeWidth="2.4" />
          : <g className="m-blink"><circle cx="-8" cy="-2" r="3.4" fill={INK} /><circle cx="8" cy="-2" r="3.4" fill={INK} /><circle cx="-9.2" cy="-3.4" r="1.2" fill="#fff" /><circle cx="6.8" cy="-3.4" r="1.2" fill="#fff" /></g>}
      <path d="M-2.4 4 h4.8 l-2.4 2.8 z" fill={PINK} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M-3.5 9 q3.5 3 3.5 0 q0 3 3.5 0" {...ink} strokeWidth="1.8" />
    </g>
  )
}

function Paw({ x = 50, y = 54, s = 1, fill = FUR }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill} stroke={INK} strokeWidth="2.6"><g className="m-toes">
      <path d="M0 2 C9 2 15 9 15 15 C15 21 9 22 0 21 C-9 22 -15 21 -15 15 C-15 9 -9 2 0 2 Z" />
      <ellipse cx="-14" cy="-7" rx="5" ry="6.5" /><ellipse cx="-5" cy="-14" rx="5" ry="6.5" />
      <ellipse cx="5" cy="-14" rx="5" ry="6.5" /><ellipse cx="14" cy="-7" rx="5" ry="6.5" />
    </g></g>
  )
}

function Flame({ x = 50, y = 50, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}><g className="m-flicker">
      <path d="M0 -26 C9 -14 18 -6 16 6 C14 18 6 22 0 22 C-6 22 -14 18 -16 6 C-17 -3 -9 -7 -8 -16 C-4 -12 -2 -9 0 -9 C2 -13 1 -19 0 -26 Z" fill={FLAME} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path className="m-core" d="M0 -2 C5 4 8 8 7 13 C6 18 3 19 0 19 C-3 19 -6 18 -7 13 C-7 8 -3 6 -2 1 C-1 3 0 3 0 -2 Z" fill={FLAME2} />
    </g></g>
  )
}

function Sparkle({ x, y, s = 1, fill = GOLD }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}><path className="m-twinkle" style={{ animationDelay: `${(x * 37 + y * 13) % 1700}ms` }} d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill={fill} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" /></g>
}

function Bolt({ x = 50, y = 50, s = 1 }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}><path className="m-bolt" d="M4 -18 L-9 3 L-1 3 L-5 18 L9 -4 L1 -4 Z" fill={GOLD} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" /></g>
}

function Speed({ x = 22, y = 50 }) {
  return <path className="m-speed" d={`M${x} ${y - 10} h-10 M${x + 2} ${y} h-14 M${x} ${y + 10} h-10`} {...ink} />
}

const GLYPHS = {
  warm_paws: () => <><Flame x={63} y={40} s={0.7} /><Paw x={44} y={56} s={1.05} /></>,
  one_week: () => (
    <>
      <rect x="26" y="27" width="48" height="44" rx="7" fill={WHITE} stroke={INK} strokeWidth="3" />
      <path d="M26 39 h48" {...ink} /><path d="M37 22 v9 M63 22 v9" {...ink} />
      <rect x="26.5" y="27.5" width="47" height="11" rx="6" fill={SAKURA} opacity=".75" />
      <text className="m-pop" x="50" y="64" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="24" fill={INK}>7</text>
    </>
  ),
  monthly_master: () => (
    <g className="m-sway">
      <path d="M50 18 v6" {...ink} />
      <rect x="40" y="23" width="20" height="6" rx="2" fill={INK} />
      <ellipse cx="50" cy="50" rx="21" ry="22" fill="#ff6b5b" stroke={INK} strokeWidth="3" />
      <path d="M33 42 q17 6 34 0 M31 52 q19 6 38 0 M34 62 q16 5 32 0" fill="none" stroke={INK} strokeWidth="1.6" opacity=".6" />
      <ellipse cx="50" cy="50" rx="8" ry="22" fill="none" stroke={INK} strokeWidth="1.6" opacity=".6" />
      <rect x="40" y="71" width="20" height="6" rx="2" fill={INK} />
      <path d="M50 77 v6" {...ink} />
      <text x="50" y="56" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="600" fontSize="15" fill={WHITE}>月</text>
    </g>
  ),
  hundred_days: () => (
    <>
      <path d="M48 80 C49 68 47 60 42 52 M49 66 C54 60 58 58 62 56" stroke="#8a5a2b" strokeWidth="5" strokeLinecap="round" fill="none" />
      <g fill={SAKURA} stroke={INK} strokeWidth="2">
        <circle cx="36" cy="40" r="12" /><circle cx="52" cy="32" r="13" /><circle cx="66" cy="44" r="12" /><circle cx="44" cy="52" r="10" /><circle cx="60" cy="56" r="8" />
      </g>
      <g fill="#fff" opacity=".85"><circle cx="40" cy="36" r="2.2" /><circle cx="55" cy="29" r="2.4" /><circle cx="64" cy="41" r="2" /></g>
      <path d="M26 78 h48" {...ink} />
      <g fill={SAKURA} stroke={INK} strokeWidth="1"><ellipse className="m-petal" cx="30" cy="58" rx="3" ry="2" /><ellipse className="m-petal p2" cx="68" cy="62" rx="3" ry="2" /><ellipse className="m-petal p3" cx="52" cy="60" rx="2.6" ry="1.8" /></g>
    </>
  ),
  year_cat: () => (
    <>
      <Head x={47} y={56} s={1} eyes="happy" />
      <path className="m-wave" d="M66 50 C70 44 70 34 66 28 C64 25 60 26 61 30 C62 36 61 42 62 48" fill={FUR} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <circle cx="47" cy="80" r="8" fill={GOLD} stroke={INK} strokeWidth="2.4" />
      <text x="47" y="84" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="600" fontSize="10" fill={INK}>福</text>
    </>
  ),
  sharp_whiskers: () => (
    <>
      <Head y={54} eyes="open" />
      <path className="m-twitch" d="M28 56 L10 50 M28 61 L10 63" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path className="m-twitch r" d="M72 56 L90 50 M72 61 L90 63" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <Sparkle x={14} y={40} s={0.9} /><Sparkle x={86} y={72} s={0.8} />
    </>
  ),
  perfect_pounce: () => (
    <>
      <path className="m-starhop" d="M50 22 L58 40 L77 41 L62 53 L67 72 L50 61 L33 72 L38 53 L23 41 L42 40 Z" fill={GOLD} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M50 40 v12 M44 46 h12" stroke={INK} strokeWidth="0" />
      <path d="M18 72 q6 -6 12 -2 M76 26 q6 -2 8 3" {...ink} strokeWidth="2.4" />
      <Paw x={50} y={80} s={0.45} />
    </>
  ),
  clean_paws: () => <><Paw x={48} y={56} s={1.15} fill="#fff4e4" /><Sparkle x={74} y={30} s={1.2} /><Sparkle x={24} y={74} s={0.8} fill={SKY} /></>,
  unbroken_thread: () => (
    <>
      <g className="m-roll">
        <circle cx="56" cy="46" r="20" fill={SAKURA} stroke={INK} strokeWidth="3" />
        <path d="M40 36 q16 6 30 -2 M38 46 q18 8 36 0 M42 58 q14 4 28 -4 M50 27 q-6 18 4 38" fill="none" stroke={INK} strokeWidth="1.8" opacity=".7" />
      </g>
      <path className="m-thread" d="M38 58 C28 66 34 74 24 78 C18 80 16 76 20 72" {...ink} />
    </>
  ),
  comeback_cat: () => (
    <>
      <path d="M32 82 L40 22 M60 82 L68 22" {...ink} />
      <path d="M37 70 h25 M39 56 h25 M41 42 h25 M43 30 h24" {...ink} strokeWidth="2.4" />
      <g className="m-climb"><Head x={54} y={30} s={0.55} eyes="happy" /></g>
      <path className="m-arrow" d="M72 58 l6 -8 l6 8 M78 50 v16" {...ink} stroke={MINT} strokeWidth="3.2" />
    </>
  ),
  quick_kitten: () => <><Speed x={24} y={56} /><g className="m-run"><Head x={56} y={56} s={0.85} /></g></>,
  cheetah_cub: () => <><Speed x={22} y={56} /><g className="m-run"><Head x={56} y={56} s={0.9} fur="#f4c36a" spots tears /></g></>,
  cheetah: () => (
    <>
      <Speed x={18} y={52} />
      <g className="m-run fast"><Head x={54} y={54} s={1.05} fur="#f4c36a" spots tears /></g>
      <path className="m-tail" d="M78 74 q8 -2 10 -10" {...ink} />
    </>
  ),
  lightning_cheetah: () => <><g className="m-run fast"><Head x={46} y={58} s={1} fur="#f4c36a" spots tears /></g><Bolt x={74} y={34} s={1.05} /></>,
  inbox_zero: () => (
    <>
      <path d="M22 50 h56 C76 68 66 76 50 76 C34 76 24 68 22 50 Z" fill={SKY} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M30 50 C34 60 40 64 50 64" fill="none" stroke="#fff" strokeWidth="3" opacity=".6" strokeLinecap="round" />
      <path className="m-steam" d="M36 40 q14 -10 28 0" {...ink} strokeDasharray="2 6" />
      <Sparkle x={70} y={30} s={1} /><Sparkle x={28} y={32} s={0.7} />
    </>
  ),
  clean_week: () => (
    <>
      <g className="m-sweep">
        <path d="M66 16 L46 58" stroke="#8a5a2b" strokeWidth="5" strokeLinecap="round" />
        <path d="M38 54 L56 62 L50 84 L24 72 Z" fill={GOLD} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <path d="M33 70 l6 -10 M40 74 l5 -10 M47 77 l3 -10" {...ink} strokeWidth="1.8" />
      </g>
      <Sparkle x={74} y={62} s={1} /><Sparkle x={80} y={40} s={0.7} fill={SKY} />
    </>
  ),
  long_memory: () => (
    <>
      <path className="m-think" d="M28 52 C20 52 18 40 28 38 C28 28 40 24 46 30 C50 22 64 22 66 32 C78 30 82 44 74 48 C80 56 70 64 62 60 C58 68 44 68 42 60 C34 64 26 60 28 52 Z" fill={WHITE} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M38 76 a3 3 0 1 0 .1 0 M30 84 a2 2 0 1 0 .1 0" fill={WHITE} stroke={INK} strokeWidth="2" />
      <text x="51" y="53" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="15" fill={INK}>100</text>
    </>
  ),
  elephant_cat: () => (
    <>
      <Head x={50} y={52} s={1.02} fur="#b9c3d6" ears="elephant" eyes="happy" />
      <g className="m-trunk">
        <path d="M50 62 C50 72 46 78 40 80" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <path d="M50 62 C50 72 46 78 40 80" fill="none" stroke="#b9c3d6" strokeWidth="3.5" strokeLinecap="round" />
      </g>
    </>
  ),
  old_friend: () => (
    <>
      <Head x={36} y={60} s={0.68} eyes="happy" />
      <Head x={64} y={60} s={0.68} fur="#cfd6e4" eyes="happy" />
      <path className="m-heart" d="M50 26 C46 20 38 22 40 30 C42 36 50 40 50 40 C50 40 58 36 60 30 C62 22 54 20 50 26 Z" fill={SAKURA} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
    </>
  ),
  phoenix_cat: () => (
    <>
      <path className="m-wing" d="M50 70 C34 70 18 58 14 38 C24 46 30 46 34 44 C28 36 28 28 30 22 C38 34 44 38 50 40 Z" fill={FLAME} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path className="m-wing r" d="M50 70 C66 70 82 58 86 38 C76 46 70 46 66 44 C72 36 72 28 70 22 C62 34 56 38 50 40 Z" fill={FLAME} stroke={INK} strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M50 66 C40 64 30 56 26 46 M50 66 C60 64 70 56 74 46" stroke={FLAME2} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Head x={50} y={56} s={0.7} eyes="closed" />
    </>
  ),
  dragon_cat: () => (
    <>
      <path className="m-water" d="M18 20 v62 M26 20 v62" stroke={SKY} strokeWidth="4" strokeLinecap="round" opacity=".7" strokeDasharray="10 6" />
      <g className="m-swim">
      <path d="M40 80 C34 66 42 50 56 42 C64 37 70 30 70 22 C76 30 78 40 72 50 C66 60 58 70 56 84" fill={GOLD} stroke={INK} strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M60 22 L70 22 L66 14 Z M70 22 L80 18 L76 28 Z" fill={FLAME} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="67" cy="30" r="2.2" fill={INK} />
      <path d="M50 52 q5 4 10 0 M46 62 q5 4 10 0 M46 72 q4 3 8 0" {...ink} strokeWidth="1.6" />
      <path d="M40 80 L32 88 L44 86 Z" fill={FLAME} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </g>
    </>
  ),
  never_give_up: () => (
    <>
      <path d="M14 80 L44 34 L56 52 L64 42 L86 80 Z" fill="#cfd6e4" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M38 43 L44 34 L50 43 Z" fill="#fff" />
      <path d="M44 34 V14" {...ink} />
      <path className="m-flag" d="M44 14 L62 19 L44 25 Z" fill={SAKURA} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <Paw x={30} y={74} s={0.35} />
    </>
  ),
  iron_paws: () => (
    <>
      <path d="M50 16 L78 26 C78 52 68 72 50 84 C32 72 22 52 22 26 Z" fill="#aab4c8" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path className="m-gleam" d="M50 22 L72 30 C72 50 64 66 50 76" fill="none" stroke="#fff" strokeWidth="2.4" opacity=".6" />
      <Paw x={50} y={50} s={0.75} fill="#e7ebf4" />
    </>
  ),
  // pop-up only
  nap_day: () => (
    <>
      <path d="M62 22 A26 26 0 1 0 78 64 A20 20 0 1 1 62 22 Z" fill={GOLD} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <g fill={INK} fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700"><text className="m-zz" x="64" y="44" fontSize="15">z</text><text className="m-zz z2" x="74" y="32" fontSize="11">z</text></g>
    </>
  ),
  rescued: () => <><Flame x={50} y={46} s={1.2} /><path className="m-beat" d="M50 78 C46 72 38 74 40 80 C42 84 50 88 50 88 C50 88 58 84 60 80 C62 74 54 72 50 78 Z" fill={SAKURA} stroke={INK} strokeWidth="2.2" /></>,
  nap_used: () => <><g className="m-breathe"><Head x={50} y={58} s={1} eyes="closed" /></g><g fill={INK} fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700"><text className="m-zz" x="70" y="32" fontSize="14">z</text><text className="m-zz z2" x="80" y="22" fontSize="10">z</text></g></>,
  paw_points: () => <Paw x={50} y={54} s={1.25} />,
  // timer modes (quiz setup)
  mode_nap: () => <><g className="m-breathe"><Head x={46} y={60} s={1.15} eyes="closed" /></g><g fill={INK} fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700"><text className="m-zz" x="70" y="30" fontSize="18">z</text><text className="m-zz z2" x="82" y="18" fontSize="13">z</text></g></>,
  mode_stroll: () => <><Head x={50} y={58} s={1.15} eyes="happy" /><path d="M14 88 q18 -6 36 0 t36 0" {...ink} stroke={MINT} /></>,
  mode_chase: () => (
    <>
      <Head x={42} y={62} s={1.05} />
      <g transform="translate(78 26) rotate(-15)"><g className="m-flutter">
        <ellipse cx="-6" cy="-3" rx="8" ry="6" fill={SAKURA} stroke={INK} strokeWidth="2" />
        <ellipse cx="6" cy="-3" rx="8" ry="6" fill={SAKURA} stroke={INK} strokeWidth="2" />
        <path d="M0 -8 v14" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      </g></g>
    </>
  ),
  mode_speed: () => <><Speed x={26} y={58} /><Head x={60} y={58} s={1.1} /></>,
  mode_flash: () => <><Head x={44} y={60} s={1.1} fur="#f4c36a" spots tears /><Bolt x={78} y={28} s={1.1} /></>,
}

// the badges themselves are little scenes (scenes.jsx)
Object.assign(GLYPHS, SCENES, SCENES3, SCENES4)

// Just the drawing, without the medallion (quiz setup, small places).
export function Glyph({ id, size = 40 }) {
  const G = GLYPHS[id]
  if (PHOTOS[id]) return <img className="glyph glyph-photo" src={PHOTOS[id]} width={size} height={size} alt="" loading="lazy" decoding="async" />
  return <svg className="glyph" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">{G ? <G /> : null}</svg>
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

// "N5" on a level medal, over the bottom of the face
function LevelChip({ id, y }) {
  const lv = id.slice(0, 2).toUpperCase()
  return (
    <g>
      <rect x={CX - 13} y={y - 8} width="26" height="15" rx="7.5" fill={`var(--${lv}, #3b2a1e)`} stroke={INK} strokeWidth="1.6" />
      <text x={CX} y={y + 3.4} textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="10.5" fill="#fff">{lv}</text>
    </g>
  )
}

// The medal: ribbon tails, a frame shaped by tier, the face with its drawing,
// a gloss, gems, and a shine that sweeps across. `locked` draws it faded with a lock.
export default function BadgeArt({ id, tier = 'bronze', size = 64, locked = false, level = 1, className = '' }) {
  const [, light] = TIER_COLORS[tier] || TIER_COLORS.bronze
  const metal = METAL_STOPS[tier] || METAL_STOPS.bronze
  const [ribbon, ribbonDark] = FAMILY_RIBBON[BADGE_FAMILY[id]] || FAMILY_RIBBON.streak
  const G = GLYPHS[id]
  const k = `${id}-${tier}`
  return (
    <svg className={`badge-art tier-${tier} ${locked ? 'is-locked' : ''} ${className}`} viewBox="-8 -10 116 132"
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
      {PHOTOS[id]
        ? <image href={PHOTOS[id]} x={CX - 37} y={CY - 37} width="74" height="74" clipPath={`url(#bp-${k})`} preserveAspectRatio="xMidYMid slice" />
        : <g className="badge-glyph" transform="translate(0 -1)">{G ? <G /> : null}</g>}
      {PHOTOS[id] && <circle cx={CX} cy={CY} r="37.6" fill="none" stroke={INK} strokeWidth="2.2" />}
      <path d="M22 38 A30 30 0 0 1 46 15" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity={PHOTOS[id] ? '.35' : '.55'} />

      {LEVEL_MEDAL.test(id) && <LevelChip id={id} y={CY + 24} />}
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
  const G = GLYPHS[id]
  const gid = `bf-${id}-${tier}`
  return (
    <svg className={`badge-art ${locked ? 'is-locked' : ''}`} viewBox="12 11 76 76" aria-hidden="true">
      <defs>
        <radialGradient id={gid} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#fff" /><stop offset=".55" stopColor={light} /><stop offset="1" stopColor={light} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="49" r="38" fill={`url(#${gid})`} />
      {PHOTOS[id]
        ? <image href={PHOTOS[id]} x="12" y="11" width="76" height="76" preserveAspectRatio="xMidYMid slice" />
        : <g transform="translate(0 -1)">{G ? <G /> : null}</g>}
      {LEVEL_MEDAL.test(id) && <LevelChip id={id} y={73} />}
      {level > 1 && !locked && (
        <g>
          <circle cx="74" cy="74" r="9" fill={INK} />
          <text x="74" y="78" textAnchor="middle" fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700" fontSize="11" fill="#fff">{level}</text>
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
