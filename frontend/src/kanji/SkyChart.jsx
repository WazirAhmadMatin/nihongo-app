// The kanji sky chart: each unit of the course is a constellation, each kanji a star.
// Learned kanji shine, mastered ones glow, the rest wait as faint points. Tap a star for its
// meaning, strokes and status; "Open" shows the full kanji page. Dark: a night sky; light: a
// woodblock-style chart on washi paper (kanji.css).
import { useMemo, useState } from 'react'
import { useT } from '../i18n'
import Icon from '../Icon'

const W = 300, H = 330
const STATE = ['new', 'learning', 'mastered', 'locked']

// A stable layout per unit: points spread over the box, joined in course order like a constellation
function layout(n, seed) {
  let x = seed * 9301 + 49297
  const rnd = () => { x = (x * 9301 + 49297) % 233280; return x / 233280 }
  const pts = []
  for (let i = 0; i < n; i++) {
    let best = null
    for (let t = 0; t < 24; t++) {                     // the candidate farthest from the others
      const p = [36 + rnd() * (W - 72), 36 + rnd() * (H - 72)]
      const d = Math.min(Infinity, ...pts.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))
      if (!best || d > best.d) best = { p, d }
    }
    pts.push(best.p)
  }
  // order them as a path: always step to the nearest unvisited star
  const path = [0], left = new Set(pts.keys()); left.delete(0)
  while (left.size) {
    const a = pts[path[path.length - 1]]
    let k = null
    for (const j of left) if (k == null || Math.hypot(pts[j][0] - a[0], pts[j][1] - a[1]) < Math.hypot(pts[k][0] - a[0], pts[k][1] - a[1])) k = j
    path.push(k); left.delete(k)
  }
  const ordered = path.map(j => pts[j])
  const links = ordered.slice(1).map((p, i) => [i, i + 1])
  for (let i = 0; i + 3 < n; i += 4) links.push([i, i + 3])     // a few cross lines, like real star charts
  const dust = Array.from({ length: 26 }, () => [rnd() * W, rnd() * H, rnd()])
  return { pts: ordered, links, dust }
}

function Star({ x, y, r }) {
  const p = []
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.48 : r
    p.push(`${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr).toFixed(1)}`)
  }
  return <polygon points={p.join(' ')} className="sky-star" />
}

export default function SkyChart({ o, s, onOpen }) {
  const { lang, num } = useT()
  const chars = useMemo(() => [...o.order], [o.order])
  const units = o.units || []
  const firstOpen = Math.max(0, units.findIndex(([, st, n]) => [...o.states.slice(st, st + n)].some(c => c === '0')))
  const [u, setU] = useState(firstOpen)
  const [pick, setPick] = useState(null)
  const [unit, start, n] = units[u] || [1, 0, 0]
  const sky = useMemo(() => layout(n, unit * 7 + 3), [n, unit])
  const idx = Array.from({ length: n }, (_, k) => start + k)
  const learnedAll = [...o.states].filter(c => c !== '0').length
  const mastery = learnedAll ? Math.round((100 * o.mastered) / learnedAll) : 0
  const here = idx.find(k => o.states[k] === '0') ?? idx[idx.length - 1]
  const focus = pick ?? here
  const info = o.sky?.[chars[focus]]
  const meaning = info ? (lang === 'fa' ? info[1] || info[0] : info[0]).split(/[,،]/)[0] : ''
  const go = d => { setPick(null); setU(v => Math.min(units.length - 1, Math.max(0, v + d))) }

  return (
    <section className="sky">
      <p className="sky-head">{s.skyUnlocked(num(learnedAll), num(o.total))} · {s.skyMastery(num(mastery))}</p>
      <div className="sky-chart">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {sky.dust.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={0.6 + r * 1.2} className="sky-dust" style={{ animationDelay: `${r * 3}s` }} />)}
          <circle cx={W * 0.62} cy={H * 0.48} r="96" className="sky-orbit" />
          <circle cx={W * 0.36} cy={H * 0.62} r="64" className="sky-orbit" />
          {sky.links.map(([a, b]) => {
            const on = o.states[idx[a]] !== '0' && o.states[idx[b]] !== '0'
            return <line key={`${a}-${b}`} x1={sky.pts[a][0]} y1={sky.pts[a][1]} x2={sky.pts[b][0]} y2={sky.pts[b][1]} className={`sky-link ${on ? 'is-on' : ''}`} />
          })}
        </svg>
        {idx.map((k, j) => {
          const [x, y] = sky.pts[j]
          const st = STATE[+o.states[k]]
          return (
            <button key={k} className={`sky-node is-${st} ${k === focus ? 'is-focus' : ''} ${k === here ? 'is-here' : ''}`}
              style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}
              onClick={() => (pick === k ? onOpen(chars[k]) : setPick(k))} aria-label={`${chars[k]}: ${s.states[st]}`}>
              <svg viewBox="0 0 40 40" className="sky-node-star" aria-hidden="true"><Star x={20} y={21} r={19} /></svg>
              <span className="jp" lang="ja">{chars[k]}</span>
            </button>
          )
        })}
        {info && (() => {
          const j = idx.indexOf(focus)
          const [x, y] = sky.pts[j] || [0, 0]
          return (
            <div className={`sky-tip ${x > W / 2 ? 'is-left' : ''} ${y > H * 0.7 ? 'is-up' : ''}`} style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}>
              <b className="jp" lang="ja">{chars[focus]}</b>
              <span>{s.skyStrokes(num(info[2]))}</span>
              <span>{s.skyMeaning} {meaning}</span>
              <span>{s.skyStatus} {s.states[STATE[+o.states[focus]]]}</span>
              <button className="btn-text" onClick={() => onOpen(chars[focus])}>{s.skyOpen}</button>
            </div>
          )
        })()}
      </div>
      <div className="sky-foot">
        <div className="sky-foot-row">
          <button className="icon-btn" onClick={() => go(-1)} disabled={u === 0} aria-label={s.skyPrev}><Icon name="chev" size={18} className="sky-prev" /></button>
          <div className="sky-current">
            <small>{s.skyUnit(num(unit))} · {s.skyCurrent}</small>
            <b><span className="jp" lang="ja">{chars[focus]}</span>{meaning && <span dir="auto"> ({meaning})</span>}</b>
          </div>
        </div>
        {!idx.some(k => o.states[k] !== '0') && <p className="sky-none">{s.skyNone}</p>}
        <button className="btn" onClick={() => go(1)} disabled={u >= units.length - 1}>{s.skyNext}</button>
      </div>
    </section>
  )
}
