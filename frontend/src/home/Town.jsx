// The living town on Today: a small Japanese street, drawn here (our own art).
// Words you got right lately hang in it as signs, so the town fills up as you learn.
// Light theme is a sunny morning street with sakura; dark is the same street at night,
// lanterns lit. The colours come from CSS (home.css), so one drawing serves both.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { wordLink } from '../lookup'
import { canFireworks } from '../fx/capable'
import { sceneOf } from '../fx/season'
import '../fx/fx.css'

// where signs hang (percent of the picture), nearest first
const SLOTS = [
  { x: 15, y: 31 }, { x: 85, y: 29 }, { x: 34, y: 47 }, { x: 66, y: 46 }, { x: 43.5, y: 37 }, { x: 56.5, y: 36 },
]

// A two-storey house front: plaster, dark beams, tiled roof, lattice windows
function House({ x, y, w, h, roof = 'roof', windows = 2, shop = false, door = true }) {
  const fl = y + h * 0.5                       // the floor between the storeys
  const ww = w / (windows * 2 + 1), wh = h * 0.2
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} className="wall" />
      <rect x={x} y={fl} width={w} height={h * 0.5} className="wall2" />
      {/* roof with eaves, and the small roof over the ground floor */}
      <path d={`M${x - w * 0.1} ${y + 3} Q${x + w / 2} ${y - h * 0.06} ${x + w * 1.1} ${y + 3} L${x + w * 0.96} ${y - h * 0.13} L${x + w * 0.04} ${y - h * 0.13} Z`} className={roof} />
      <path d={`M${x - w * 0.07} ${fl + 2} L${x + w * 1.07} ${fl + 2} L${x + w} ${fl - h * 0.06} L${x} ${fl - h * 0.06} Z`} className={roof} />
      <path d={`M${x} ${y} V${y + h} M${x + w} ${y} V${y + h}`} className="post" />
      {Array.from({ length: windows }, (_, i) => {
        const wx = x + ww * (i * 2 + 1), wy = y + h * 0.14
        return (
          <g key={i}>
            <rect x={wx} y={wy} width={ww} height={wh} className="win" />
            <path d={`M${wx + ww / 3} ${wy} v${wh} M${wx + 2 * ww / 3} ${wy} v${wh} M${wx} ${wy + wh / 2} h${ww}`} className="lattice" />
          </g>
        )
      })}
      {door && !shop && <><rect x={x + w * 0.56} y={y + h * 0.66} width={w * 0.26} height={h * 0.34} className="door" />
        <rect x={x + w * 0.14} y={y + h * 0.68} width={w * 0.3} height={h * 0.16} className="win" /></>}
    </g>
  )
}

export function TownArt() {
  return (
    <svg className="town-art" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="town-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="sky1" /><stop offset=".62" className="sky2" />
        </linearGradient>
        <radialGradient id="town-glow" cx=".5" cy=".5" r=".5">
          <stop offset="0" className="glow1" /><stop offset="1" className="glow2" />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill="url(#town-sky)" />
      <circle cx="330" cy="40" r="17" className="sun" />
      <g className="stars">
        {[[40, 20], [92, 46], [150, 14], [212, 34], [262, 12], [372, 74], [120, 70], [385, 18], [20, 64], [246, 60], [300, 26]].map(([x, y], i) =>
          <circle key={i} cx={x} cy={y} r={i % 3 ? 1 : 1.6} style={{ animationDelay: `${i * 0.37}s` }} />)}
      </g>
      {/* far city: towers, a pagoda, a radio mast */}
      <g className="far">
        <rect x="150" y="104" width="18" height="50" /><rect x="170" y="86" width="14" height="68" />
        <rect x="186" y="112" width="12" height="42" /><rect x="214" y="96" width="16" height="58" />
        <rect x="232" y="116" width="20" height="38" />
        <path d="M200 154 V96 M196 110 h8 M193 124 h14 M191 138 h18 M200 96 l-5 -26 h10 z" className="mast" />
      </g>
      <g className="far-win">
        {[[154, 112], [160, 124], [174, 96], [174, 110], [218, 104], [224, 120], [236, 124], [244, 134], [154, 136]].map(([x, y], i) =>
          <rect key={i} x={x} y={y} width="3" height="3" />)}
      </g>
      {/* pavements and road, narrowing to the far end */}
      <path d="M0 300 L166 150 L234 150 L400 300 Z" className="pave" />
      <path d="M44 300 L186 150 L214 150 L356 300 Z" className="road" />
      <path d="M200 300 V280 M200 262 V248 M200 234 V224 M200 212 V205 M200 196 V191 M200 184 V180 M200 175 V172" className="lane" />
      <path d="M0 300 L166 150 M400 300 L234 150" className="curb" />

      {/* left side, far to near */}
      <House x={146} y={120} w={30} h={42} windows={1} roof="roof alt" />
      <House x={90} y={86} w={62} h={104} windows={2} />
      <rect x="150" y="174" width="13" height="24" rx="1.5" className="vend" /><rect x="152" y="177" width="9" height="9" className="vend-glow" />
      <House x={-8} y={36} w={104} h={214} windows={2} shop roof="roof alt" />
      {/* the shop: striped awning, noren curtain, a paper lantern pair */}
      <path d="M-8 168 L100 168 L92 188 L-2 188 Z" className="awning" />
      <path d="M8 168 L22 168 L19 188 L5 188 Z M36 168 L50 168 L48 188 L34 188 Z M64 168 L78 168 L77 188 L63 188 Z" className="awning-stripe" />
      <g className="noren">
        <rect x="10" y="190" width="18" height="30" /><rect x="31" y="190" width="18" height="30" /><rect x="52" y="190" width="18" height="30" />
        <text x="19" y="210" className="noren-t">や</text><text x="40" y="210" className="noren-t">き</text><text x="61" y="210" className="noren-t">と</text>
      </g>
      <rect x="10" y="220" width="60" height="30" className="shopfront" />
      <g className="lanterns">
        <circle cx="82" cy="208" r="20" fill="url(#town-glow)" className="halo" />
        <path d="M82 188 V194" className="string" /><rect x="75" y="194" width="14" height="20" rx="6" className="lantern" />
        <path d="M75 199 h14 M75 204 h14 M75 209 h14" className="lantern-rib" />
      </g>
      <circle cx="104" cy="214" r="7" className="pot-plant" /><rect x="100" y="216" width="8" height="8" rx="1" className="pot" />

      {/* right side, far to near */}
      <House x={224} y={120} w={30} h={42} windows={1} />
      <House x={248} y={86} w={62} h={104} windows={2} roof="roof alt" />
      <House x={304} y={36} w={104} h={214} windows={2} />
      {/* a lit vertical sign on the near-right house */}
      <rect x="312" y="112" width="20" height="48" rx="3" className="vsign" />
      <text x="322" y="131" className="vsign-t">喫</text><text x="322" y="152" className="vsign-t">茶</text>
      {/* sakura tree */}
      <g className="tree">
        <path d="M282 238 C280 210 288 190 278 168" className="trunk" />
        <path d="M281 196 C292 188 300 184 306 172" className="trunk thin" />
        <circle cx="262" cy="160" r="24" className="bloom" /><circle cx="288" cy="148" r="27" className="bloom b2" />
        <circle cx="310" cy="166" r="20" className="bloom" /><circle cx="276" cy="178" r="17" className="bloom b2" />
        <circle cx="300" cy="186" r="13" className="bloom" />
      </g>
      {/* poles and wires */}
      <path d="M124 196 V54 M114 64 H134 M117 74 H131 M290 130 V62 M282 70 H298" className="pole" />
      <path d="M124 64 Q206 104 290 70 M124 74 Q212 116 290 76 M124 64 Q60 80 -4 66 M290 70 Q350 86 404 62" className="wire" />
      <rect x="352" y="26" width="26" height="17" className="flag" /><circle cx="365" cy="34.5" r="5" className="flag-sun" />
      <g className="petals">
        {[[250, 130], [280, 110], [330, 150], [230, 170], [300, 100], [210, 140]].map(([x, y], i) =>
          <ellipse key={i} cx={x} cy={y} rx="2.6" ry="1.6" style={{ animationDelay: `${i * 1.1}s` }} />)}
      </g>
    </svg>
  )
}

// Moving light over the drawing, on strong phones only; it waits until the page itself is ready
function TownLight({ scene }) {
  const host = useRef(null)
  useEffect(() => {
    if (!scene) return
    let gone = false, off
    const later = setTimeout(() => import('../fx/townLight').then(m => { if (!gone) off = m.lightTown(host.current, scene) }).catch(() => {}), 1200)
    return () => { gone = true; clearTimeout(later); off?.() }
  }, [])
  return <div className="town-light" ref={host} aria-hidden="true" />
}

export default function Town({ words = [], children }) {
  const { lang } = useT()
  const [scene] = useState(() => (canFireworks() ? sceneOf() : null))      // the real season and hour, on strong phones
  const shown = words.slice(0, SLOTS.length)
  const slots = SLOTS.slice(0, Math.max(shown.length, 2))     // two empty signs wait for the first words
  const signs = useRef(null)
  const [covered, setCovered] = useState([])                  // signs that would hang over a nearer one stay away
  const ids = shown.map(w => w.id).join()
  useLayoutEffect(() => {
    const box = signs.current, up = [], off = []
    ;[...box.children].forEach((el, i) => {
      const me = { x: SLOTS[i].x * box.clientWidth / 100, y: SLOTS[i].y * box.clientHeight / 100, w: el.offsetWidth, h: el.offsetHeight }
      if (up.some(o => Math.abs(o.x - me.x) < (o.w + me.w) / 2 + 2 && Math.abs(o.y - me.y) < (o.h + me.h) / 2 + 2)) off.push(i)
      else up.push(me)
    })
    setCovered(off)
  }, [ids, lang])
  return (
    <div className="town" data-season={scene?.season}>
      <TownArt />
      <TownLight scene={scene} />
      <div className="town-signs" ref={signs}>
        {slots.map((p, i) => {
          const w = shown[i]
          return (
            <span key={w ? w.id : `empty${i}`} className={`town-sign ${w ? '' : 'is-empty'} ${covered.includes(i) ? 'is-covered' : ''}`} {...wordLink(w)}
              style={{ insetInlineStart: lang === 'fa' ? `${100 - p.x}%` : `${p.x}%`, top: `${p.y}%`, '--d': `${i * 120}ms` }}>
              {w ? <>
                {lang === 'fa' && <small className="town-fa" dir="rtl">{w.persian.split(/[،,]/)[0]}</small>}
                <b className="jp" lang="ja">{w.kanji}</b>
              </> : <b aria-hidden="true">?</b>}
            </span>
          )
        })}
      </div>
      {children}
    </div>
  )
}
