// The pictures inside the badges: little scenes starring the study cat, each on its
// own background. Same ink and fur as the mascot (quiz/Cat.jsx); all original art.
// Drawn in a 100×100 box; the visible face is the circle at (50, 50), radius 38.
// Classes starting with m- animate (index.css).

export const INK = '#3b2a1e', FUR = '#f2b36b', PINK = '#f29aa4', BELLY = '#fff1de', WHITE = '#fffefb'
export const C = {}
export const CHEETAH = '#f4c36a', GREY = '#c9d1de'
export const SAKURA = '#ff8fb5', GOLD = '#f5c84c', FLAME = '#ff8a3d', FLAME2 = '#ffd166', SKY = '#6fb7f2', MINT = '#3cc08f', RED = '#ff5d5d'
export const ink = { fill: 'none', stroke: INK, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' }

// ── Backgrounds ────────────────────────────────────────────────────────────────
export const BGS = {
  sky:     ['#bfe3ff', '#eef8ff'],
  night:   ['#2b2f6b', '#4c4f9e'],
  sunset:  ['#ffcf8a', '#ffe9d1'],
  meadow:  ['#c6e9ff', '#f0fbff'],
  water:   ['#9fd8ff', '#dff3ff'],
  blossom: ['#ffd6e6', '#fff3f8'],
  gold:    ['#ffe28a', '#fff8dc'],
  storm:   ['#3a3f78', '#6a6fb8'],
  mint:    ['#c9f2e2', '#f1fcf7'],
}

export function Clouds() {
  return (
    <g fill="#fff" opacity=".95">
      <g className="m-drift"><ellipse cx="26" cy="28" rx="9" ry="4.5" /><ellipse cx="32" cy="25" rx="6" ry="4.5" /></g>
      <g className="m-drift d2"><ellipse cx="72" cy="22" rx="8" ry="4" /><ellipse cx="77" cy="20" rx="5" ry="4" /></g>
    </g>
  )
}

export function Stars() {
  return (
    <g fill="#fff">
      {[[22, 26, 1.6], [34, 18, 1.1], [70, 20, 1.4], [80, 34, 1.1], [60, 30, 0.9], [28, 40, 0.9]].map(([x, y, r], i) => (
        <circle key={i} className="m-star" style={{ animationDelay: `${i * 0.37}s` }} cx={x} cy={y} r={r} />
      ))}
    </g>
  )
}

export function Scene({ k, bg = 'sky', ground = null, children, extra = null }) {
  const [top, bottom] = BGS[bg]
  return (
    <g>
      <defs>
        <clipPath id={`sc-${k}`}><circle cx="50" cy="50" r="38" /></clipPath>
        <linearGradient id={`sg-${k}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient>
      </defs>
      <g clipPath={`url(#sc-${k})`}>
        <rect x="10" y="10" width="80" height="80" fill={`url(#sg-${k})`} />
        {(bg === 'sky' || bg === 'meadow') && <Clouds />}
        {(bg === 'night' || bg === 'storm') && <Stars />}
        {extra}
        {ground === 'grass' && <ellipse cx="50" cy="96" rx="52" ry="22" fill="#9ddf8a" stroke={INK} strokeWidth="2" />}
        {ground === 'sand' && <ellipse cx="50" cy="96" rx="52" ry="20" fill="#f3d38c" stroke={INK} strokeWidth="2" />}
        {ground === 'floor' && <rect x="10" y="76" width="80" height="20" fill="#e9d2b4" stroke={INK} strokeWidth="2" />}
        {children}
      </g>
    </g>
  )
}

// ── The cat ────────────────────────────────────────────────────────────────────
function Eyes({ eyes }) {
  if (eyes === 'happy') return <path d="M-12 -1 q4 -5 8 0 M4 -1 q4 -5 8 0" {...ink} />
  if (eyes === 'closed') return <path d="M-12 -1 q4 3.5 8 0 M4 -1 q4 3.5 8 0" {...ink} />
  if (eyes === 'wink') return <g><path d="M-12 -1 q4 -5 8 0" {...ink} /><circle cx="8" cy="-2" r="3.4" fill={INK} /><circle cx="6.8" cy="-3.4" r="1.2" fill="#fff" /></g>
  if (eyes === 'star') return (
    <g fill={GOLD} stroke={INK} strokeWidth="1.1" strokeLinejoin="round">
      <path className="m-twinkle" d="M-8 -7 l1.6 3.4 3.7 .5 -2.7 2.6 .7 3.7 -3.3 -1.8 -3.3 1.8 .7 -3.7 -2.7 -2.6 3.7 -.5z" />
      <path className="m-twinkle" style={{ animationDelay: '.4s' }} d="M8 -7 l1.6 3.4 3.7 .5 -2.7 2.6 .7 3.7 -3.3 -1.8 -3.3 1.8 .7 -3.7 -2.7 -2.6 3.7 -.5z" />
    </g>
  )
  const up = eyes === 'up' ? -1.6 : 0
  return (
    <g>
      {eyes === 'focus' && <path d="M-13 -9 l9 3 M13 -9 l-9 3" {...ink} strokeWidth="2.2" />}
      <g className="m-blink">
        <circle cx="-8" cy="-2" r="3.6" fill={INK} /><circle cx="8" cy="-2" r="3.6" fill={INK} />
        <circle cx="-9.2" cy={-3.6 + up} r="1.3" fill="#fff" /><circle cx="6.8" cy={-3.6 + up} r="1.3" fill="#fff" />
      </g>
    </g>
  )
}

function Mouth({ mouth }) {
  if (mouth === 'smile') return <path d="M-4.5 7.5 q4.5 7 9 0 z" fill="#c4505c" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
  if (mouth === 'o') return <ellipse cx="0" cy="9.5" rx="2.2" ry="2.6" fill="#c4505c" stroke={INK} strokeWidth="1.6" />
  if (mouth === 'tongue') return <g><path d="M-3.5 8 q3.5 3 3.5 0 q0 3 3.5 0" {...ink} strokeWidth="1.8" /><path className="m-lick" d="M-1.5 10 q1.5 5 3 0" fill="#ff7b8f" stroke={INK} strokeWidth="1.3" /></g>
  if (mouth === 'grin') return <path d="M-7 7 q7 7 14 0" {...ink} strokeWidth="2" />
  return <path d="M-3.5 8 q3.5 3 3.5 0 q0 3 3.5 0" {...ink} strokeWidth="1.8" />
}

// Head centred at (x, y). eyes: open happy closed wink star focus up · mouth: w smile o tongue grin
export function Kitty({ x = 50, y = 50, s = 1, fur = FUR, eyes = 'open', mouth = 'w', spots = false, ears = 'cat', blush = true, tilt = 0, children }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${s})`}>
      {ears === 'elephant' ? (
        <g className="m-flap" fill={fur} stroke={INK} strokeWidth="2.4">
          <ellipse cx="-24" cy="-2" rx="13" ry="16" /><ellipse cx="24" cy="-2" rx="13" ry="16" />
          <ellipse cx="-24" cy="-2" rx="7" ry="10" fill={PINK} stroke="none" /><ellipse cx="24" cy="-2" rx="7" ry="10" fill={PINK} stroke="none" />
        </g>
      ) : (
        <>
          <path d="M-20 -4 L-16 -26 L-4 -15 Z M20 -4 L16 -26 L4 -15 Z" fill={fur} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M-15 -10 L-13.6 -20 L-8 -15 Z M15 -10 L13.6 -20 L8 -15 Z" fill={PINK} />
        </>
      )}
      <ellipse cx="0" cy="0" rx="21" ry="17" fill={fur} stroke={INK} strokeWidth="2.4" />
      {spots && <g fill="#8a5a2b"><circle cx="-12" cy="-9" r="1.8" /><circle cx="-5" cy="-12" r="1.6" /><circle cx="6" cy="-12" r="1.6" /><circle cx="13" cy="-8" r="1.8" /><circle cx="-15" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" /></g>}
      {spots && <path d="M-9 3 q-2 6 -4 10 M9 3 q2 6 4 10" stroke={INK} strokeWidth="1.6" fill="none" strokeLinecap="round" />}
      {!spots && <path d="M-3 -15 l1 4 M0 -16 v4 M3 -15 l-1 4" stroke="#d68f43" strokeWidth="1.6" strokeLinecap="round" />}
      {blush && <g fill={PINK} opacity=".55"><ellipse cx="-13" cy="5" rx="4" ry="2.4" /><ellipse cx="13" cy="5" rx="4" ry="2.4" /></g>}
      <Eyes eyes={eyes} />
      <path d="M-2.4 3.4 h4.8 l-2.4 2.8 z" fill={PINK} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <Mouth mouth={mouth} />
      {children}
    </g>
  )
}

// Sitting body, centred at (x, y); the head goes on top at about (x, y - 17).
export function Sitting({ x, y, s = 1, fur = FUR, tail = 'right', paws = true }) {
  const t = tail === 'right' ? 1 : -1
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="m-tailwag" style={{ transformOrigin: t > 0 ? '0% 100%' : '100% 100%' }}>
        <path d={`M${10 * t} 8 C${26 * t} 8 ${26 * t} -12 ${17 * t} -17`} fill="none" stroke={INK} strokeWidth="7.5" strokeLinecap="round" />
        <path d={`M${10 * t} 8 C${26 * t} 8 ${26 * t} -12 ${17 * t} -17`} fill="none" stroke={fur} strokeWidth="4" strokeLinecap="round" />
      </g>
      <ellipse cx="0" cy="0" rx="15" ry="13" fill={fur} stroke={INK} strokeWidth="2.4" />
      <ellipse cx="0" cy="3" rx="8" ry="8" fill={BELLY} />
      {paws && <g fill={fur} stroke={INK} strokeWidth="2"><ellipse cx="-6" cy="12" rx="5" ry="3.4" /><ellipse cx="6" cy="12" rx="5" ry="3.4" /></g>}
    </g>
  )
}

// Running body, facing right, centred at (x, y); the head goes at about (x + 15, y - 7).
export function Running({ x, y, s = 1, fur = FUR, spots = false, fast = false }) {
  const leg = { stroke: INK, strokeWidth: 6.5, strokeLinecap: 'round' }
  const legIn = { stroke: fur, strokeWidth: 3.2, strokeLinecap: 'round' }
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className={`m-gallop ${fast ? 'fast' : ''}`}>
        <path d="M-14 0 C-24 -2 -28 -10 -26 -16" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <path d="M-14 0 C-24 -2 -28 -10 -26 -16" fill="none" stroke={fur} strokeWidth="3.6" strokeLinecap="round" />
        <g className="m-legs-a"><path d="M8 5 L17 12" {...leg} /><path d="M8 5 L17 12" {...legIn} /><path d="M-10 5 L-19 10" {...leg} /><path d="M-10 5 L-19 10" {...legIn} /></g>
        <g className="m-legs-b"><path d="M4 6 L9 15" {...leg} /><path d="M4 6 L9 15" {...legIn} /><path d="M-7 6 L-11 15" {...leg} /><path d="M-7 6 L-11 15" {...legIn} /></g>
        <ellipse cx="0" cy="0" rx="17" ry="9.5" fill={fur} stroke={INK} strokeWidth="2.4" />
        {spots && <g fill="#8a5a2b"><circle cx="-8" cy="-3" r="1.7" /><circle cx="-1" cy="-5" r="1.5" /><circle cx="6" cy="-2" r="1.6" /><circle cx="-11" cy="3" r="1.4" /><circle cx="2" cy="3" r="1.4" /></g>}
      </g>
    </g>
  )
}

export function Flame({ x, y, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}><g className="m-flicker">
      <path d="M0 -26 C9 -14 18 -6 16 6 C14 18 6 22 0 22 C-6 22 -14 18 -16 6 C-17 -3 -9 -7 -8 -16 C-4 -12 -2 -9 0 -9 C2 -13 1 -19 0 -26 Z" fill={FLAME} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path className="m-core" d="M0 -2 C5 4 8 8 7 13 C6 18 3 19 0 19 C-3 19 -6 18 -7 13 C-7 8 -3 6 -2 1 C-1 3 0 3 0 -2 Z" fill={FLAME2} />
    </g></g>
  )
}

export function Spark({ x, y, s = 1, fill = GOLD, delay = 0 }) {
  return <g transform={`translate(${x} ${y}) scale(${s})`}><path className="m-twinkle" style={{ animationDelay: `${delay}s` }} d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill={fill} stroke={INK} strokeWidth="1.1" strokeLinejoin="round" /></g>
}

export function Bolt({ x, y, s = 1, rot = 0 }) {
  return <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}><path className="m-bolt" d="M4 -18 L-9 3 L-1 3 L-5 18 L9 -4 L1 -4 Z" fill={GOLD} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" /></g>
}

export function SpeedLines({ x, y, color = INK }) {
  return <path className="m-speed" d={`M${x} ${y - 8} h-12 M${x + 3} ${y} h-16 M${x} ${y + 8} h-12`} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
}

export function Puffs({ x, y }) {
  return (
    <g fill="#fff" stroke={INK} strokeWidth="1.6">
      <circle className="m-puff" cx={x} cy={y} r="4" />
      <circle className="m-puff p2" cx={x - 7} cy={y - 3} r="3" />
      <circle className="m-puff p3" cx={x - 12} cy={y + 1} r="2.4" />
    </g>
  )
}

export function Paw({ x, y, s = 1, fill = FUR, rot = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} fill={fill} stroke={INK} strokeWidth="2.2">
      <ellipse cx="0" cy="3" rx="7" ry="6" />
      <g fill={PINK} stroke="none"><ellipse cx="0" cy="4" rx="3.4" ry="2.6" /><circle cx="-4" cy="-2" r="1.4" /><circle cx="0" cy="-3.4" r="1.4" /><circle cx="4" cy="-2" r="1.4" /></g>
    </g>
  )
}

// An arm from the shoulder to a paw: a soft curve, outlined like the rest of the cat.
export function Arm({ from, to, bend = 0, fur = FUR, s = 1, paw = true }) {
  const [x1, y1] = from, [x2, y2] = to
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend
  const d = `M${x1} ${y1} Q${mx} ${my} ${x2} ${y2}`
  const ang = Math.atan2(y2 - my, x2 - mx) * 180 / Math.PI + 90
  return (
    <g>
      <path d={d} fill="none" stroke={INK} strokeWidth={8 * s} strokeLinecap="round" />
      <path d={d} fill="none" stroke={fur} strokeWidth={4.6 * s} strokeLinecap="round" />
      {paw && <Paw x={x2} y={y2} s={0.5 * s} rot={ang} fill={fur} />}
    </g>
  )
}

// ── The scenes ─────────────────────────────────────────────────────────────────
export const SCENES = {
  // warming its paws at a little campfire
  warm_paws: () => (
    <Scene k="warm_paws" bg="sunset" ground="sand">
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
        <rect x="56" y="74" width="24" height="5" rx="2.5" fill="#a0683a" transform="rotate(-12 68 76)" />
        <rect x="56" y="74" width="24" height="5" rx="2.5" fill="#8a5a2b" transform="rotate(12 68 76)" />
      </g>
      <Flame x={68} y={64} s={0.52} />
      <Spark x={60} y={44} s={0.45} delay={0.2} /><Spark x={78} y={48} s={0.4} delay={0.9} />
      <Sitting x={36} y={70} s={0.85} tail="left" paws={false} />
      <Arm from={[42, 64]} to={[54, 62]} bend={0.15} s={0.9} /><Arm from={[42, 70]} to={[53, 71]} bend={-0.1} s={0.9} />
      <Kitty x={35} y={50} s={0.62} eyes="happy" mouth="smile" />
      <path className="m-steam" d="M52 56 q2 -4 0 -8 M57 58 q2 -4 0 -8" fill="none" stroke="#ff9a5a" strokeWidth="1.8" strokeLinecap="round" />
    </Scene>
  ),

  // seven days ticked off, pencil in paw
  one_week: () => (
    <Scene k="one_week" bg="sky">
      <rect x="40" y="24" width="40" height="40" rx="6" fill={WHITE} stroke={INK} strokeWidth="2.4" transform="rotate(6 60 44)" />
      <g transform="rotate(6 60 44)">
        <rect x="40" y="24" width="40" height="10" rx="5" fill={SAKURA} stroke={INK} strokeWidth="2.4" />
        {[...Array(7)].map((_, i) => {
          const cx = 47 + (i % 4) * 9, cy = 42 + Math.floor(i / 4) * 11
          return <path key={i} className="m-check" style={{ animationDelay: `${i * 0.25}s` }} d={`M${cx - 3} ${cy} l2.5 2.6 l4.5 -5`} fill="none" stroke={MINT} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        })}
      </g>
      <Sitting x={30} y={78} s={0.8} paws={false} />
      <Kitty x={30} y={60} s={0.6} eyes="happy" mouth="smile" />
      <g className="m-write"><path d="M40 70 L54 56" stroke="#f2b630" strokeWidth="4" strokeLinecap="round" /><path d="M40 70 L54 56" stroke={INK} strokeWidth="1" strokeLinecap="round" opacity=".5" /><path d="M54 56 l2 -2" stroke={PINK} strokeWidth="4" strokeLinecap="round" /></g>
      <Arm from={[34, 74]} to={[41, 70]} bend={0.2} s={0.85} />
    </Scene>
  ),

  // a month of nights: lantern in paw under the moon
  monthly_master: () => (
    <Scene k="monthly_master" bg="night" ground="grass">
      <circle cx="72" cy="28" r="8" fill="#fff6c9" stroke={INK} strokeWidth="1.8" />
      <circle cx="69" cy="26" r="1.6" fill="#f0e2a0" /><circle cx="74" cy="31" r="1.2" fill="#f0e2a0" />
      <Sitting x={38} y={74} s={0.8} />
      <Kitty x={37} y={56} s={0.6} eyes="up" mouth="o" />

      <g transform="translate(6 -4)"><g className="m-sway">
        <path d="M62 46 v4" {...ink} />
        <rect x="57" y="49" width="10" height="3" rx="1" fill={INK} />
        <ellipse cx="62" cy="58" rx="8" ry="8.5" fill="#ff6b5b" stroke={INK} strokeWidth="2" />
        <ellipse cx="62" cy="58" rx="8" ry="8.5" fill="#ffd166" opacity=".35" className="m-glow" />
        <path d="M55 55 q7 2 14 0 M55 61 q7 2 14 0" fill="none" stroke={INK} strokeWidth="1" opacity=".5" />
        <rect x="57" y="65" width="10" height="3" rx="1" fill={INK} />
      </g></g>
      <Arm from={[44, 68]} to={[67, 41]} bend={0.18} s={0.85} />
    </Scene>
  ),

  // napping under the cherry tree, petals falling
  hundred_days: () => (
    <Scene k="hundred_days" bg="blossom" ground="grass">
      <path d="M66 82 C67 66 64 56 58 48 M66 64 C71 58 76 56 80 54" stroke="#8a5a2b" strokeWidth="5" strokeLinecap="round" fill="none" />
      <g fill={SAKURA} stroke={INK} strokeWidth="1.8">
        <circle cx="56" cy="34" r="10" /><circle cx="70" cy="28" r="11" /><circle cx="82" cy="40" r="10" /><circle cx="64" cy="44" r="8" /><circle cx="48" cy="44" r="7" />
      </g>
      <g fill="#fff" opacity=".8"><circle cx="70" cy="25" r="1.8" /><circle cx="56" cy="31" r="1.6" /><circle cx="81" cy="37" r="1.6" /></g>
      <g fill={SAKURA} stroke={INK} strokeWidth=".8">
        <ellipse className="m-petal" cx="40" cy="52" rx="2.6" ry="1.7" /><ellipse className="m-petal p2" cx="56" cy="56" rx="2.6" ry="1.7" /><ellipse className="m-petal p3" cx="30" cy="46" rx="2.4" ry="1.6" />
      </g>
      <g className="m-breathe">
        <ellipse cx="38" cy="76" rx="20" ry="9" fill={FUR} stroke={INK} strokeWidth="2.4" />
        <path d="M54 78 C62 80 62 70 56 70" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        <path d="M54 78 C62 80 62 70 56 70" fill="none" stroke={FUR} strokeWidth="2.8" strokeLinecap="round" />
        <Kitty x={28} y={68} s={0.5} eyes="closed" mouth="w" />
      </g>
      <g fill={INK} fontFamily="Fredoka Variable, Fredoka, sans-serif" fontWeight="700"><text className="m-zz" x="36" y="54" fontSize="9">z</text><text className="m-zz z2" x="42" y="47" fontSize="7">z</text></g>
    </Scene>
  ),

  // a waving beckoning cat with its lucky coin
  year_cat: () => (
    <Scene k="year_cat" bg="gold" extra={<RaysIn />}>
      <Sitting x={50} y={72} s={1.05} paws />
      <path d="M41 61 q9 6 18 0" fill="none" stroke={RED} strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="66" r="4.5" fill={GOLD} stroke={INK} strokeWidth="1.6" />
      <g className="m-wave" style={{ transformOrigin: '30% 100%' }}>
        <path d="M62 62 C66 54 68 44 66 38" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <path d="M62 62 C66 54 68 44 66 38" fill="none" stroke={FUR} strokeWidth="5.5" strokeLinecap="round" />
        <Paw x={66} y={36} s={0.6} />
      </g>
      <Kitty x={48} y={47} s={0.72} eyes="happy" mouth="smile" />
      <g transform="translate(30 76)"><ellipse rx="8" ry="6" fill={GOLD} stroke={INK} strokeWidth="1.8" /><text y="3" textAnchor="middle" fontFamily="Klee One, serif" fontWeight="600" fontSize="8" fill={INK}>福</text></g>
      <Spark x={24} y={34} s={0.5} /><Spark x={76} y={70} s={0.45} delay={0.8} />
    </Scene>
  ),

  // too cool: sunglasses and shining whiskers
  sharp_whiskers: () => (
    <Scene k="sharp_whiskers" bg="sky">
      <Sitting x={50} y={80} s={0.95} />
      <Kitty x={50} y={56} s={0.95} eyes="open" mouth="grin">
        <g className="m-shades">
          <path d="M-17 -6 h13 q1 8 -6 8 q-7 0 -7 -8 z M4 -6 h13 q0 8 -7 8 q-7 0 -6 -8 z" fill="#1f2340" stroke={INK} strokeWidth="1.6" />
          <path d="M-4 -5 h8" stroke={INK} strokeWidth="1.8" />
          <path d="M-14 -4 l4 0 M7 -4 l4 0" stroke="#7fb8ff" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      </Kitty>
      <g className="m-twitch"><path d="M33 58 L14 52 M33 63 L14 65" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /></g>
      <g className="m-twitch r"><path d="M67 58 L86 52 M67 63 L86 65" stroke={INK} strokeWidth="1.8" strokeLinecap="round" /></g>
      <Spark x={18} y={46} s={0.55} /><Spark x={82} y={70} s={0.5} delay={0.6} /><Spark x={76} y={30} s={0.4} delay={1.1} fill="#fff" />
    </Scene>
  ),

  // mid-air pounce on a star
  perfect_pounce: () => (
    <Scene k="perfect_pounce" bg="sky" ground="grass">
      <path className="m-trail" d="M16 82 Q24 62 38 60" fill="none" stroke="#fff" strokeWidth="2.4" strokeDasharray="3 5" strokeLinecap="round" />
      <g className="m-pounce">
        {/* tail and back legs trail behind */}
        <path d="M34 66 C24 66 18 60 16 54" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <path d="M34 66 C24 66 18 60 16 54" fill="none" stroke={FUR} strokeWidth="3.6" strokeLinecap="round" />
        <Arm from={[38, 68]} to={[28, 78]} bend={-0.1} s={0.8} />
        <Arm from={[42, 70]} to={[34, 82]} bend={-0.1} s={0.8} />
        <ellipse cx="46" cy="60" rx="15" ry="9.5" fill={FUR} stroke={INK} strokeWidth="2.4" transform="rotate(-32 46 60)" />
        <ellipse cx="48" cy="61" rx="7" ry="5" fill={BELLY} transform="rotate(-32 48 61)" />
        {/* front paws reach for the star */}
        <Arm from={[54, 52]} to={[66, 36]} bend={0.1} s={0.8} />
        <Arm from={[56, 56]} to={[70, 42]} bend={0.1} s={0.8} />
        <Kitty x={55} y={44} s={0.5} eyes="star" mouth="smile" tilt={-20} />
      </g>
      <g className="m-starhop">
        <path d="M74 14 l3.8 7.8 8.6 1.2 -6.2 6 1.5 8.5 -7.7 -4 -7.7 4 1.5 -8.5 -6.2 -6 8.6 -1.2z" fill={GOLD} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      </g>
    </Scene>
  ),

  // a good wash: paw licking and soap bubbles
  clean_paws: () => (
    <Scene k="clean_paws" bg="water">
      <g fill="#fff" fillOpacity=".55" stroke="#fff" strokeWidth="1.4">
        <circle className="m-bubble" cx="70" cy="66" r="5" /><circle className="m-bubble b2" cx="78" cy="56" r="3.4" />
        <circle className="m-bubble b3" cx="64" cy="52" r="2.6" /><circle className="m-bubble" style={{ animationDelay: '1.6s' }} cx="74" cy="40" r="4" />
      </g>
      <Sitting x={44} y={78} s={0.95} paws={false} />
      <Kitty x={42} y={54} s={0.8} eyes="closed" mouth="tongue" />
      <g className="m-wash">
        <path d="M54 76 C58 70 58 66 56 62" fill="none" stroke={INK} strokeWidth="8.5" strokeLinecap="round" />
        <path d="M54 76 C58 70 58 66 56 62" fill="none" stroke={FUR} strokeWidth="5" strokeLinecap="round" />
        <Paw x={55} y={60} s={0.6} rot={-20} />
      </g>
      <Spark x={24} y={36} s={0.5} fill="#fff" />
    </Scene>
  ),

  // chasing the ball of yarn
  unbroken_thread: () => (
    <Scene k="unbroken_thread" bg="blossom" ground="floor">
      <path className="m-thread" d="M70 72 C60 82 46 66 34 74 C26 79 20 72 14 76" fill="none" stroke="#e0457b" strokeWidth="2" strokeLinecap="round" />
      <g className="m-rollby">
        <g className="m-roll">
          <circle cx="72" cy="64" r="11" fill={SAKURA} stroke={INK} strokeWidth="2.2" />
          <path d="M63 60 q9 4 18 -2 M62 66 q10 5 20 0 M66 73 q7 2 13 -3 M70 53 q-5 10 2 21" fill="none" stroke={INK} strokeWidth="1.3" opacity=".65" />
        </g>
      </g>
      <Sitting x={36} y={66} s={0.85} />
      <Kitty x={35} y={47} s={0.66} eyes="star" mouth="o" />
      <g className="m-bat"><Arm from={[44, 62]} to={[58, 60]} bend={0.2} s={0.85} /></g>
    </Scene>
  ),

  // climbing back up, the flag in sight
  comeback_cat: () => (
    <Scene k="comeback_cat" bg="sky">
      <path d="M34 92 L40 22 M58 92 L64 22" stroke="#a0683a" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M36 78 h23 M37 64 h24 M38 50 h24 M39 36 h24" stroke="#a0683a" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M63 30 v-12" {...ink} /><path className="m-flag" style={{ transformOrigin: '100% 50%' }} d="M63 18 l-11 3.5 11 3.5 z" fill={MINT} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <g className="m-climb">
        <ellipse cx="50" cy="62" rx="10" ry="12" fill={FUR} stroke={INK} strokeWidth="2.2" />
        <Paw x={41} y={50} s={0.5} /><Paw x={60} y={48} s={0.5} />
        <Kitty x={50} y={46} s={0.55} eyes="focus" mouth="grin" />
      </g>
      <path className="m-arrow" d="M78 62 l6 -8 6 8 M84 54 v16" fill="none" stroke={MINT} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </Scene>
  ),

  // zooming kitten, dust behind
  quick_kitten: () => (
    <Scene k="quick_kitten" bg="meadow" ground="grass">
      <SpeedLines x={26} y={58} color="#fff" />
      <Puffs x={30} y={74} />
      <Running x={50} y={64} s={0.85} />
      <Kitty x={63} y={54} s={0.55} eyes="happy" mouth="smile" />
    </Scene>
  ),

  // a cheetah cub on a skateboard
  cheetah_cub: () => (
    <Scene k="cheetah_cub" bg="sunset" ground="sand">
      <SpeedLines x={24} y={52} color="#fff" />
      <g className="m-skate">
        <path d="M28 74 h40 q4 0 6 -4" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <path d="M28 74 h40 q4 0 6 -4" fill="none" stroke="#5ab0ff" strokeWidth="2.6" strokeLinecap="round" />
        <g fill="#fff" stroke={INK} strokeWidth="1.8"><circle className="m-wheel" cx="36" cy="79" r="3.4" /><circle className="m-wheel" cx="62" cy="79" r="3.4" /></g>
        <Sitting x={48} y={62} s={0.78} fur={CHEETAH} />
        <Kitty x={48} y={45} s={0.6} fur={CHEETAH} spots eyes="wink" mouth="smile" />
      </g>
    </Scene>
  ),

  // full sprint against the stopwatch
  cheetah: () => (
    <Scene k="cheetah" bg="sky" ground="sand">
      <SpeedLines x={22} y={60} color="#fff" />
      <Running x={46} y={64} s={0.95} fur={CHEETAH} spots fast />
      <Kitty x={61} y={54} s={0.6} fur={CHEETAH} spots eyes="focus" mouth="grin" />
      <g transform="translate(74 28)">
        <circle r="9" fill={WHITE} stroke={INK} strokeWidth="2" />
        <rect x="-2" y="-13" width="4" height="4" rx="1" fill={INK} />
        <path className="m-hand" d="M0 0 V-6" stroke={RED} strokeWidth="2" strokeLinecap="round" />
        <circle r="1.4" fill={INK} />
      </g>
    </Scene>
  ),

  // surfing a lightning bolt through the storm
  lightning_cheetah: () => (
    <Scene k="lightning_cheetah" bg="storm">
      <g fill="#8d92c9" stroke={INK} strokeWidth="1.6"><ellipse cx="28" cy="26" rx="12" ry="6" /><ellipse cx="74" cy="22" rx="11" ry="5.5" /></g>
      <g className="m-surf">
        <Bolt x={50} y={70} s={1.25} rot={-62} />
        <Sitting x={48} y={56} s={0.78} fur={CHEETAH} paws={false} />
        <Kitty x={48} y={39} s={0.6} fur={CHEETAH} spots eyes="star" mouth="smile" />
      </g>
      <Bolt x={22} y={44} s={0.45} rot={10} /><Bolt x={80} y={52} s={0.4} rot={-10} />
    </Scene>
  ),

  // licking the empty bowl clean
  inbox_zero: () => (
    <Scene k="inbox_zero" bg="mint" ground="floor">
      <Sitting x={40} y={64} s={0.85} paws={false} />
      <Kitty x={40} y={45} s={0.66} eyes="happy" mouth="tongue" />
      <path d="M44 70 h36 C78 84 72 88 62 88 C52 88 46 84 44 70 Z" fill={SKY} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M50 74 C52 80 56 82 62 82" fill="none" stroke="#fff" strokeWidth="2" opacity=".6" strokeLinecap="round" />
      <Arm from={[44, 62]} to={[50, 72]} bend={-0.25} s={0.85} />
      <Spark x={74} y={52} s={0.6} /><Spark x={84} y={66} s={0.4} delay={0.7} fill="#fff" /><Spark x={62} y={36} s={0.45} delay={1.2} />
    </Scene>
  ),

  // spring cleaning with a headscarf and broom
  clean_week: () => (
    <Scene k="clean_week" bg="sky" ground="floor">
      <g fill="#e6d7c5" stroke={INK} strokeWidth="1.4">
        <circle className="m-puff" cx="70" cy="76" r="4" /><circle className="m-puff p2" cx="78" cy="72" r="3" /><circle className="m-puff p3" cx="64" cy="70" r="2.4" />
      </g>
      <Sitting x={36} y={66} s={0.85} paws={false} />
      <Kitty x={36} y={47} s={0.66} eyes="happy" mouth="smile">
        <path d="M-20 -8 q20 -16 40 0 l-2 4 q-18 -10 -36 0 z" fill={RED} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
        <g fill="#fff"><circle cx="-10" cy="-10" r="1.4" /><circle cx="0" cy="-13" r="1.4" /><circle cx="10" cy="-10" r="1.4" /></g>
      </Kitty>
      <g className="m-sweep" style={{ transformOrigin: '0% 0%' }}>
        <path d="M50 40 L62 74" stroke="#a0683a" strokeWidth="3.6" strokeLinecap="round" />
        <path d="M54 72 L70 72 L72 84 L54 84 Z" fill={GOLD} stroke={INK} strokeWidth="2" strokeLinejoin="round" transform="rotate(-20 62 78)" />
        <Arm from={[44, 60]} to={[54, 52]} bend={0.2} s={0.8} />
      </g>
    </Scene>
  ),

  // a head full of words
  long_memory: () => (
    <Scene k="long_memory" bg="sky">
      <g transform="translate(50 40) scale(.82) translate(-52 -33)">
        <path className="m-think" d="M30 40 C20 40 18 28 28 26 C28 16 42 12 48 18 C52 10 68 10 70 20 C82 18 86 32 78 36 C84 44 74 52 66 48 C62 56 46 56 44 48 C36 52 28 48 30 40 Z" fill={WHITE} stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
        <g fontFamily="Klee One, serif" fontWeight="600" fill={INK}>
          <text className="m-word" x="33" y="40" fontSize="12">あ</text>
          <text className="m-word w2" x="48" y="33" fontSize="13">漢</text>
          <text className="m-word w3" x="63" y="42" fontSize="12">カ</text>
        </g>
      </g>
      <circle cx="40" cy="60" r="2.4" fill={WHITE} stroke={INK} strokeWidth="1.4" /><circle cx="36" cy="65" r="1.6" fill={WHITE} stroke={INK} strokeWidth="1.2" />
      <Sitting x={50} y={86} s={0.8} />
      <Kitty x={50} y={70} s={0.6} eyes="up" mouth="o" />
    </Scene>
  ),

  // big ears, little trunk, a happy splash
  elephant_cat: () => (
    <Scene k="elephant_cat" bg="meadow" ground="grass">
      <g fill={SKY} stroke={INK} strokeWidth="1.2">
        <path className="m-drop" d="M74 30 q-2 4 0 6 q2 -2 0 -6z" /><path className="m-drop d2" d="M80 36 q-2 4 0 6 q2 -2 0 -6z" /><path className="m-drop d3" d="M68 26 q-2 4 0 6 q2 -2 0 -6z" />
      </g>
      <Sitting x={46} y={76} s={0.9} fur={GREY} />
      <Kitty x={46} y={54} s={0.72} fur={GREY} ears="elephant" eyes="happy" mouth="w" />
      <g className="m-trunk" style={{ transformOrigin: '0% 0%' }}>
        <path d="M46 60 C46 72 60 74 66 62 C69 55 69 46 72 40" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
        <path d="M46 60 C46 72 60 74 66 62 C69 55 69 46 72 40" fill="none" stroke={GREY} strokeWidth="3.6" strokeLinecap="round" />
      </g>
    </Scene>
  ),

  // two friends, one hug
  old_friend: () => (
    <Scene k="old_friend" bg="sunset" ground="grass">
      <Sitting x={34} y={74} s={0.75} tail="left" />
      <Sitting x={64} y={74} s={0.75} fur={GREY} />
      <path d="M40 66 C46 62 54 62 58 66" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M40 66 C46 62 54 62 58 66" fill="none" stroke={FUR} strokeWidth="3" strokeLinecap="round" />
      <Kitty x={36} y={56} s={0.55} eyes="happy" mouth="smile" tilt={10} />
      <Kitty x={62} y={56} s={0.55} fur={GREY} eyes="happy" mouth="smile" tilt={-10} />
      <path className="m-heart" d="M50 30 C46 24 38 26 40 34 C42 40 50 44 50 44 C50 44 58 40 60 34 C62 26 54 24 50 30 Z" fill="#ff5d8f" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </Scene>
  ),

  // rising from the flames on fiery wings
  phoenix_cat: () => (
    <Scene k="phoenix_cat" bg="sunset">
      <g fill={FLAME2} stroke={INK} strokeWidth=".8">
        <circle className="m-ember" cx="30" cy="80" r="1.8" /><circle className="m-ember e2" cx="50" cy="84" r="1.6" /><circle className="m-ember e3" cx="70" cy="80" r="1.8" />
      </g>
      <path className="m-wing" d="M46 62 C32 64 16 54 14 34 C24 42 28 42 32 40 C26 32 28 26 30 20 C36 32 42 38 48 48 Z" fill={FLAME} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path className="m-wing r" d="M54 62 C68 64 84 54 86 34 C76 42 72 42 68 40 C74 32 72 26 70 20 C64 32 58 38 52 48 Z" fill={FLAME} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M30 40 C34 48 40 52 46 54 M70 40 C66 48 60 52 54 54" stroke={FLAME2} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <g className="m-rise">
        <Sitting x={50} y={70} s={0.75} />
        <Kitty x={50} y={52} s={0.58} eyes="closed" mouth="smile" />
      </g>
    </Scene>
  ),

  // a koi with cat ears leaping up the waterfall
  dragon_cat: () => (
    <Scene k="dragon_cat" bg="water">
      <rect x="10" y="10" width="26" height="80" fill="#cdeeff" />
      <path className="m-water" d="M16 10 v80 M24 10 v80 M32 10 v80" stroke="#fff" strokeWidth="2.4" strokeDasharray="8 6" strokeLinecap="round" />
      <g fill="#fff" stroke={SKY} strokeWidth="1.2">
        <circle className="m-splash" cx="38" cy="82" r="2.4" /><circle className="m-splash s2" cx="46" cy="86" r="1.8" /><circle className="m-splash s3" cx="30" cy="86" r="1.6" />
      </g>
      <g className="m-leap">
        <g transform="rotate(-52 52 58)">
          {/* tail, fins, body */}
          <path d="M31 58 L18 47 L23 58 L18 69 Z" fill={FLAME} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M46 48 L54 39 L61 49 Z" fill="#ffb27a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M30 58 C36 46 60 43 75 52 C79 55 79 59 75 62 C60 71 36 70 30 58 Z" fill="#ff7a45" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M55 64 L58 73 L64 64 Z" fill="#ffb27a" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <g fill="#fff"><ellipse cx="46" cy="54" rx="6" ry="3.6" /><ellipse cx="38" cy="62" rx="3.4" ry="2.4" /><ellipse cx="58" cy="61" rx="3" ry="2" /></g>
          <path d="M50 52 q3 6 0 12 M56 51 q3 7 0 14" fill="none" stroke={INK} strokeWidth="1.2" opacity=".35" />
          {/* head: cat ears, eye, whiskers */}
          <path d="M64 48 L65 39 L70 46 Z M70 47 L74 40 L75 49 Z" fill="#ff7a45" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="70" cy="54" r="2.4" fill={INK} /><circle cx="69.3" cy="53.2" r=".8" fill="#fff" />
          <path d="M74 58 q1.5 1.6 3 0" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
          <path d="M76 56 l8 -3 M76 59 l8 2" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
        </g>
      </g>
    </Scene>
  ),

  // on top of the mountain, flag planted
  never_give_up: () => (
    <Scene k="never_give_up" bg="sky">
      <path d="M8 92 L44 48 L54 58 L62 50 L94 92 Z" fill="#cdd5e3" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M38 56 L44 48 L50 56 L46 54 L42 57 Z" fill="#fff" />
      <path d="M60 58 V20" {...ink} strokeWidth="2.6" />
      <path className="m-flag" d="M60 20 L74 24 L60 29 Z" fill="#ff5d8f" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <Sitting x={46} y={56} s={0.7} tail="left" />
      <Arm from={[50, 52]} to={[59, 42]} bend={0.15} s={0.8} />
      <Kitty x={45} y={40} s={0.52} eyes="happy" mouth="smile" />
      <path className="m-sweat" d="M30 32 q-2 4 0 5 q2 -1 0 -5z" fill={SKY} stroke={INK} strokeWidth="1" />
    </Scene>
  ),

  // a knight's helmet and an iron paw
  iron_paws: () => (
    <Scene k="iron_paws" bg="sky">
      <path d="M66 44 L82 49 C82 66 76 76 66 83 C56 76 50 66 50 49 Z" fill="#aab4c8" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path className="m-gleam" d="M66 48 L78 52 C78 64 74 72 66 78" fill="none" stroke="#fff" strokeWidth="2" opacity=".6" />
      <Paw x={66} y={62} s={0.5} fill="#e7ebf4" />
      <Sitting x={40} y={76} s={0.85} />
      <Kitty x={40} y={56} s={0.66} eyes="focus" mouth="grin">
        <path d="M-20 -9 C-20 -28 20 -28 20 -9 Z" fill="#c3ccda" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        <path d="M-22 -9 h44" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        <path d="M-14 -16 q4 -6 10 -7" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
        <path d="M0 -24 v-6" stroke={RED} strokeWidth="4" strokeLinecap="round" className="m-plume" />
      </Kitty>
      <g className="m-flex">
        <path d="M52 70 C58 64 60 58 58 52" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <path d="M52 70 C58 64 60 58 58 52" fill="none" stroke="#c3ccda" strokeWidth="5.4" strokeLinecap="round" />
        <Paw x={58} y={50} s={0.62} fill="#c3ccda" />
      </g>
      <Spark x={22} y={34} s={0.45} fill="#fff" />
    </Scene>
  ),
}

// rays behind the beckoning cat
function RaysIn() {
  return (
    <g className="m-raysin" fill="#fff" opacity=".55">
      {[...Array(12)].map((_, i) => <path key={i} d="M50 50 L46 6 L54 6 Z" transform={`rotate(${i * 30} 50 50)`} />)}
    </g>
  )
}
