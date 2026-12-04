// An original cartoon cat that reacts to the quiz score, meme style.
// mood: 'proud' (80%+), 'unsure' (60–79%), 'cry' (below 60%),
//       plus 'hello' and 'sleep' for the home-screen buddy
const FUR = '#f2b36b', INK = '#3b2a1e', PINK = '#f29aa4', TEAR = '#6fb7f2'

function Eyes({ mood }) {
  if (mood === 'hello') return (             // bright eyes
    <g>
      <circle cx="62" cy="80" r="10" fill={INK} /><circle cx="108" cy="80" r="10" fill={INK} />
      <circle cx="58" cy="76" r="4" fill="#fff" /><circle cx="104" cy="76" r="4" fill="#fff" />
    </g>
  )
  if (mood === 'sleep') return (             // closed, peaceful
    <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round">
      <path d="M52 80 q10 7 20 0" /><path d="M98 80 q10 7 20 0" />
    </g>
  )
  if (mood === 'proud') return (            // smug, closed ^ ^
    <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round">
      <path d="M52 78 q10 -10 20 0" /><path d="M98 78 q10 -10 20 0" />
    </g>
  )
  if (mood === 'unsure') return (           // side-eye under heavy lids
    <g>
      <ellipse cx="62" cy="80" rx="11" ry="9" fill="#fff" stroke={INK} strokeWidth="3" />
      <ellipse cx="108" cy="80" rx="11" ry="9" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="68" cy="82" r="5" fill={INK} /><circle cx="114" cy="82" r="5" fill={INK} />
      <path d="M50 76 h24 M96 76 h24" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </g>
  )
  return (                                   // big glossy eyes, brows up
    <g>
      <path d="M50 62 q10 -8 22 -2 M120 62 q-10 -8 -22 -2" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <circle cx="62" cy="80" r="13" fill={INK} /><circle cx="108" cy="80" r="13" fill={INK} />
      <circle cx="57" cy="75" r="5" fill="#fff" /><circle cx="103" cy="75" r="5" fill="#fff" />
      <circle cx="66" cy="86" r="2.5" fill="#fff" /><circle cx="112" cy="86" r="2.5" fill="#fff" />
      <path className="tear" d="M52 92 q-4 14 0 26 q4 -12 0 -26z" fill={TEAR} />
      <path className="tear t2" d="M118 92 q4 14 0 26 q-4 -12 0 -26z" fill={TEAR} />
    </g>
  )
}

function Mouth({ mood }) {
  const s = { fill: 'none', stroke: INK, strokeWidth: 3.5, strokeLinecap: 'round', strokeLinejoin: 'round' }
  if (mood === 'proud') return <path {...s} d="M74 100 q5.5 7 11 0 q5.5 7 11 0" />
  if (mood === 'hello') return <path d="M74 99 q11 16 22 0 z" fill="#c4505c" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
  if (mood === 'sleep') return <path {...s} d="M80 103 q5 3 10 0" />
  if (mood === 'unsure') return <path {...s} d="M72 104 q5 -4 9 0 t9 0 t9 0" />
  return <path {...s} d="M73 108 q12 -12 24 0" />
}

// Just the drawing, for the mascot elsewhere in the app.
export function CatFace({ mood = 'hello', size = 120, className = '' }) {
  return (
    <svg className={`cat-face cat-${mood} ${className}`} viewBox="0 0 170 150" width={size} height={size * 150 / 170} aria-hidden="true">
      {mood === 'proud' && (
        <g fill="#f5c84c">
          <path d="M18 34 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" />
          <path d="M150 22 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z" />
        </g>
      )}
      {mood === 'unsure' && <path d="M138 52 q-7 11 0 16 q7 -5 0 -16z" fill={TEAR} />}
      {mood === 'sleep' && (
        <g className="zz" fill={INK} fontFamily="Fredoka Variable, sans-serif" fontWeight="700">
          <text x="132" y="40" fontSize="22">z</text><text x="148" y="22" fontSize="16">z</text>
        </g>
      )}
      {/* ears */}
      <path d="M30 70 L36 18 L72 46 Z" fill={FUR} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M140 70 L134 18 L98 46 Z" fill={FUR} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M40 56 L43 30 L60 46 Z M130 56 L127 30 L110 46 Z" fill={PINK} />
      {/* head */}
      <ellipse cx="85" cy="88" rx="62" ry="50" fill={FUR} stroke={INK} strokeWidth="3.5" />
      <path d="M76 44 l3 12 M85 42 v14 M94 44 l-3 12" stroke="#d68f43" strokeWidth="3.5" strokeLinecap="round" />
      {mood !== 'unsure' && <g fill={PINK} opacity=".55"><ellipse cx="44" cy="100" rx="9" ry="5" /><ellipse cx="126" cy="100" rx="9" ry="5" /></g>}
      <Eyes mood={mood} />
      <path d="M80 92 h10 l-5 6z" fill={PINK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <g stroke={INK} strokeWidth="2" strokeLinecap="round">
        <path d="M40 92 L14 86 M40 98 L14 100 M130 92 L156 86 M130 98 L156 100" />
      </g>
      <Mouth mood={mood} />
    </svg>
  )
}

export default function Cat({ mood, caption }) {
  return (
    <figure className={`cat cat-${mood}`}>
      <CatFace mood={mood} size={170} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}
