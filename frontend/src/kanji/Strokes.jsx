// Stroke order (KanjiVG, CC BY-SA 3.0): an animation that draws the kanji stroke by stroke,
// and a pad where the learner draws it with a finger, checked stroke by stroke.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n'
import { glowAlong, warmGlow } from '../fx/spark'
import '../fx/fx.css'

const cache = new Map()
export function useStrokes(hex) {
  const [data, setData] = useState(() => cache.get(hex) || null)
  useEffect(() => {
    if (!hex) return
    if (cache.has(hex)) { setData(cache.get(hex)); return }
    let live = true
    fetch(`/kanji/${hex}.json`).then(r => r.ok ? r.json() : null).then(d => {
      if (d) cache.set(hex, d)
      if (live) setData(d)
    }).catch(() => {})
    return () => { live = false }
  }, [hex])
  return data
}

// Points along each stroke (in the 109×109 box), measured once with a hidden SVG
function useGeometry(paths) {
  return useMemo(() => {
    if (!paths || typeof document === 'undefined') return null
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden'
    document.body.appendChild(svg)
    const out = paths.map(d => {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      p.setAttribute('d', d); svg.appendChild(p)
      const len = p.getTotalLength()
      const pts = Array.from({ length: 9 }, (_, i) => { const q = p.getPointAtLength(len * i / 8); return [q.x, q.y] })
      const fine = Array.from({ length: 17 }, (_, i) => { const q = p.getPointAtLength(len * i / 16); return [q.x / 109, q.y / 109] })
      return { len, pts, fine }                    // fine: for the light that follows the stroke (fx/glow.js)
    })
    svg.remove()
    return out
  }, [paths])
}

export function StrokeAnimator({ hex, size = 200, autoPlay = true, speed = 1, labels }) {
  const { ratio } = useT()
  const L = { replay: 'Replay', step: 'Stroke', nums: 'Numbers', ...labels }
  const data = useStrokes(hex)
  const geo = useGeometry(data?.s)
  const [shown, setShown] = useState(autoPlay ? 0 : null)   // strokes fully drawn; null = all
  const [nums, setNums] = useState(false)
  const timer = useRef(null)
  const n = data?.s.length || 0

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { if (autoPlay && data) play() }, [data])       // eslint-disable-line react-hooks/exhaustive-deps

  function play() {
    clearTimeout(timer.current)
    setShown(0)
    let i = 0
    const tick = () => { i += 1; setShown(i); if (i < n) timer.current = setTimeout(tick, 520 / speed) }
    timer.current = setTimeout(tick, 200)
  }
  function step() {
    clearTimeout(timer.current)
    setShown(s => (s == null || s >= n ? 1 : s + 1))
  }

  if (!data) return <div className="k-pad k-pad-empty" style={{ width: size, height: size }} />
  return (
    <div className="k-anim">
      <svg className="k-pad" viewBox="0 0 109 109" width={size} height={size} role="img" aria-label="stroke order">
        <Grid />
        {data.s.map((d, i) => <path key={'g' + i} d={d} className="k-ghost" />)}
        {data.s.map((d, i) => {
          const len = geo?.[i]?.len || 200
          const done = shown == null || i < shown
          return <path key={i} d={d} className={`k-ink ${i === (shown ?? 0) - 1 ? 'is-last' : ''}`}
            style={{ strokeDasharray: len, strokeDashoffset: done ? 0 : len, transition: done ? `stroke-dashoffset ${0.45 / speed}s ease-out` : 'none' }} />
        })}
        {nums && data.n.map(([x, y], i) => <text key={i} x={x} y={y} className="k-num">{i + 1}</text>)}
      </svg>
      <div className="k-anim-ctrl">
        <button type="button" className="chip" onClick={play}>↻ {L.replay}</button>
        <button type="button" className="chip" onClick={step}>{L.step} {ratio(shown == null ? n : shown, n)} ›</button>
        <button type="button" className={`chip ${nums ? 'is-on' : ''}`} aria-pressed={nums} onClick={() => setNums(v => !v)}>{L.nums}</button>
      </div>
    </div>
  )
}

function Grid() {
  return <g className="k-grid"><path d="M54.5 0v109M0 54.5h109" /></g>
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])

// Does a drawn stroke match the expected one? Start and end near the right places,
// and going the right way (so 一 drawn right to left doesn't count).
function matches(drawn, g) {
  if (drawn.length < 2) return false
  const a = drawn[0], b = drawn[drawn.length - 1]
  const s = g.pts[0], e = g.pts[g.pts.length - 1]
  const tol = Math.max(16, Math.min(26, g.len * 0.35))
  if (dist(a, s) > tol || dist(b, e) > tol) return false
  // the drawn line also passes near the stroke's middle (for hooks and curves)
  const mid = g.pts[4]
  return drawn.some(p => dist(p, mid) < tol + 4)
}

/**
 * Draw the kanji. mode "outline": the kanji shows faintly underneath; "memory": an empty box.
 * onDone({ mistakes, strokes, passed }) once every stroke is drawn.
 */
export function TracePad({ hex, size = 260, mode = 'outline', onDone, labels }) {
  const { num, ratio } = useT()
  const data = useStrokes(hex)
  const geo = useGeometry(data?.s)
  const [done, setDone] = useState(0)                 // strokes drawn correctly
  const [line, setLine] = useState(null)              // the stroke being drawn (points)
  const [miss, setMiss] = useState(0)
  const [missHere, setMissHere] = useState(0)
  const [shake, setShake] = useState(false)
  const svg = useRef(null)
  const n = data?.s.length || 0

  useEffect(() => { setDone(0); setMiss(0); setMissHere(0); setLine(null) }, [hex, mode])
  useEffect(warmGlow, [])

  function point(e) {
    const r = svg.current.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 109, ((e.clientY - r.top) / r.height) * 109]
  }
  function down(e) {
    if (!geo || done >= n) return
    e.preventDefault()
    svg.current.setPointerCapture?.(e.pointerId)
    setLine([point(e)])
  }
  function move(e) {
    if (!line) return
    e.preventDefault()
    setLine(l => l && [...l, point(e)])
  }
  function up() {
    if (!line) return
    const ok = matches(line, geo[done])
    setLine(null)
    if (line.length < 2 || (dist(line[0], line[line.length - 1]) < 3 && geo[done].len > 10)) return   // a tap, not a stroke
    if (ok) {
      const next = done + 1
      setDone(next); setMissHere(0)
      glowAlong(svg.current, geo.slice(0, next).map(g => g.fine), next >= n)
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light')
      if (next >= n) {
        const allowed = Math.max(2, Math.ceil(n / 4))
        onDone?.({ mistakes: miss, strokes: n, passed: miss <= allowed })
      }
    } else {
      setMiss(m => m + 1); setMissHere(m => m + 1)
      setShake(true); setTimeout(() => setShake(false), 400)
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('error')
    }
  }
  function reset() { setDone(0); setMiss(0); setMissHere(0); setLine(null) }

  if (!data) return <div className="k-pad k-pad-empty" style={{ width: size, height: size }} />
  const hint = missHere >= 2 || (mode === 'memory' && done === 0 && missHere >= 1)
  return (
    <div className="k-trace">
      <svg ref={svg} className={`k-pad is-draw ${shake ? 'is-shake' : ''}`} viewBox="0 0 109 109" width={size} height={size}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setLine(null)}
        style={{ touchAction: 'none' }} role="img" aria-label={labels?.pad || 'drawing pad'}>
        <Grid />
        {mode === 'outline' && data.s.map((d, i) => <path key={'g' + i} d={d} className="k-ghost" />)}
        {data.s.slice(0, done).map((d, i) => <path key={i} d={d} className="k-ink" />)}
        {hint && done < n && <path d={data.s[done]} className="k-hint" />}
        {line && <polyline points={line.map(p => p.join(',')).join(' ')} className="k-user" />}
      </svg>
      <div className="k-anim-ctrl">
        <span className="k-count">{ratio(done, n)}</span>
        {miss > 0 && <span className="k-miss">✗ {num(miss)}</span>}
        <button type="button" className="chip" onClick={reset}>{labels?.again || 'Again'}</button>
        {mode === 'memory' && done < n && <button type="button" className="chip k-giveup"
          onClick={() => onDone?.({ mistakes: miss, strokes: n, passed: false, gaveUp: true })}>{labels?.giveUp || "I don't remember"}</button>}
      </div>
    </div>
  )
}
