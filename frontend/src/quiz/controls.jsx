// Touch controls for the quiz options: a spinning wheel (number of questions, topic), a segmented
// switch with a sliding thumb, level chips with a sliding pill, and a snap slider for the timer.
// Every change ticks Telegram's haptics. All of them work with keys and screen readers, and in RTL.
import { useEffect, useLayoutEffect, useRef, useState, useId } from 'react'
import { createPortal } from 'react-dom'
import { m, AnimatePresence } from 'motion/react'
import { SPRING } from '../motion/Press'
import { useBack } from '../hooks/useTelegram'

const haptic = () => window.Telegram?.WebApp?.HapticFeedback
export const tick = () => haptic()?.selectionChanged?.()
const bump = (s = 'light') => haptic()?.impactOccurred?.(s)
const isRtl = () => document.documentElement.dir === 'rtl'

// While a finger is on a control, a vertical drag shouldn't pull Telegram's sheet down
function holdSwipes(on) {
  try { const tg = window.Telegram?.WebApp; on ? tg?.disableVerticalSwipes?.() : tg?.enableVerticalSwipes?.() } catch { /* older Telegram */ }
}

// ── Wheel: a drum that spins with a finger and snaps to one value ─────────────────────────
export function Wheel({ values, value, onChange, label = v => v, itemH = 46, rows = 3, ariaLabel, className = '' }) {
  const box = useRef(null)
  const items = useRef([])
  const at = useRef(Math.max(0, values.indexOf(value)))     // the row in the middle right now
  const settle = useRef(0)
  const frame = useRef(0)
  const touching = useRef(false)
  const latest = useRef({ value, onChange })
  latest.current = { value, onChange }
  const idx = Math.max(0, values.indexOf(value))
  const pad = itemH * (rows - 1) / 2

  // 3D look: rows tilt and fade the further they are from the middle
  const paint = () => {
    const el = box.current
    if (!el) return
    const f = el.scrollTop / itemH
    items.current.forEach((it, i) => {
      if (!it) return
      const d = Math.max(-2.2, Math.min(2.2, i - f))
      it.style.transform = `rotateX(${d * -20}deg) scale(${1 - Math.abs(d) * 0.08})`
      it.style.opacity = String(Math.max(0.25, 1 - Math.abs(d) * 0.3))
      it.classList.toggle('is-on', Math.abs(d) < 0.5)
    })
    const i = Math.max(0, Math.min(values.length - 1, Math.round(f)))
    if (i !== at.current) { at.current = i; tick() }
  }
  const target = useRef(null)                                // a row we're spinning to on purpose (− / +, a tap)
  const goTo = (i, smooth = true) => {
    const el = box.current
    if (!el) return
    i = Math.max(0, Math.min(values.length - 1, i))
    if (Math.abs(el.scrollTop - i * itemH) < 1) { target.current = null; return }
    target.current = i
    el.scrollTo({ top: i * itemH, behavior: smooth ? 'smooth' : 'auto' })
  }
  // The wheel came to rest: land exactly on a row, then report its value
  const rest = () => {
    const el = box.current
    if (!el || touching.current) return
    if (target.current != null) {                        // our own spin: finish it even if it was cut short
      const top = target.current * itemH
      target.current = null
      if (Math.abs(el.scrollTop - top) >= 1) { el.scrollTop = top; paint() }
      return
    }
    if (Math.abs(el.scrollTop - at.current * itemH) >= 1) goTo(at.current)
    const v = values[at.current]
    if (v !== undefined && v !== latest.current.value) latest.current.onChange(v)
  }
  const onScroll = () => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(paint)
    clearTimeout(settle.current)
    settle.current = setTimeout(rest, 180)
  }

  useLayoutEffect(() => { if (box.current) { box.current.scrollTop = idx * itemH; at.current = idx; paint() } }, [])   // eslint-disable-line
  useEffect(() => { if (!touching.current) goTo(idx) }, [idx])           // eslint-disable-line
  useEffect(() => () => { clearTimeout(settle.current); cancelAnimationFrame(frame.current) }, [])

  const key = e => {
    const step = { ArrowUp: -1, ArrowDown: 1, PageUp: -3, PageDown: 3 }[e.key]
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); onChange(values[e.key === 'Home' ? 0 : values.length - 1]); return }
    if (!step) return
    e.preventDefault()
    const v = values[Math.max(0, Math.min(values.length - 1, idx + step))]
    if (v !== value) { tick(); onChange(v) }
  }
  const down = () => { touching.current = true; target.current = null; holdSwipes(true) }
  const up = () => { touching.current = false; holdSwipes(false); onScroll() }

  return (
    <div className={`wheel ${className}`} style={{ '--wh': `${itemH}px`, height: itemH * rows }}>
      <div className="wheel-band" aria-hidden />
      <div ref={box} className="wheel-scroll" onScroll={onScroll} tabIndex={0} onKeyDown={key}
        role="spinbutton" aria-label={ariaLabel} aria-valuenow={typeof value === 'number' ? value : idx}
        aria-valuetext={String(label(value))} aria-valuemin={typeof values[0] === 'number' ? values[0] : 0}
        aria-valuemax={typeof values[0] === 'number' ? values[values.length - 1] : values.length - 1}
        onTouchStart={down} onTouchEnd={up} onTouchCancel={up}
        style={{ paddingBlock: pad }}>
        {values.map((v, i) => (
          <div key={String(v)} ref={el => { items.current[i] = el }} className="wheel-item" aria-hidden
            onClick={() => { goTo(i); if (v !== value) { tick(); onChange(v) } }}>
            {label(v)}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Count dial: − wheel + ─────────────────────────────────────────────────────────────────
export function CountDial({ values, value, onChange, label, ariaLabel, less, more, unit }) {
  const i = Math.max(0, values.indexOf(value))
  const stepTo = j => { if (j < 0 || j >= values.length) { bump('rigid'); return } bump('light'); onChange(values[j]) }
  return (
    <div className="qdial">
      <m.button className="qdial-btn" aria-label={less} disabled={i <= 0} whileTap={{ scale: 0.86 }} transition={SPRING}
        onClick={() => stepTo(i - 1)}>−</m.button>
      <div className="qdial-mid">
        <Wheel values={values} value={value} onChange={onChange} label={label} ariaLabel={ariaLabel} itemH={46} rows={3} />
        {unit && <span className="qdial-unit">{unit}</span>}
      </div>
      <m.button className="qdial-btn" aria-label={more} disabled={i >= values.length - 1} whileTap={{ scale: 0.86 }} transition={SPRING}
        onClick={() => stepTo(i + 1)}>+</m.button>
    </div>
  )
}

// ── Switch: two to four choices, a thumb slides to the chosen one ─────────────────────────
export function Switch({ options, value, onChange, label = o => o, ariaLabel }) {
  const id = useId()
  return (
    <div className="switch" role="radiogroup" aria-label={ariaLabel}>
      {options.map(o => {
        const on = value === o
        return (
          <button key={String(o)} role="radio" aria-checked={on} className="switch-opt"
            onClick={() => { if (!on) { tick(); onChange(o) } }}>
            {on && <m.span layoutId={`sw${id}`} className="switch-thumb" transition={SPRING} />}
            <span className="switch-label">{label(o)}</span>
          </button>
        )
      })}
    </div>
  )
}

// ── Level chips: a coloured pill slides to the chosen level ───────────────────────────────
export function LevelChips({ levels, value, isLocked, onPick, onLocked, label, ariaLabel }) {
  const id = useId()
  return (
    <div className="chips lv-chips" role="radiogroup" aria-label={ariaLabel}>
      {levels.map(l => {
        const locked = isLocked(l)
        const on = !locked && value === l
        return (
          <m.button key={String(l)} role="radio" aria-checked={on} whileTap={{ scale: 0.93 }} transition={SPRING}
            className={`chip-lv ${locked ? 'is-locked' : ''}`} style={{ '--lv': l ? `var(--${l})` : 'var(--accent)' }}
            onClick={() => { tick(); locked ? onLocked(l) : onPick(l) }}>
            {on && <m.span layoutId={`lv${id}`} className="chip-lv-pill" transition={SPRING} />}
            <span className="chip-lv-label">{label(l, locked)}</span>
          </m.button>
        )
      })}
    </div>
  )
}

// ── Snap slider: a thumb you drag along stops (the timer: calm → fast) ────────────────────
export function SnapSlider({ stops, value, onChange, thumb, stopLabel, ariaLabel, valueText }) {
  const rail = useRef(null)
  const [drag, setDrag] = useState(false)
  const i = Math.max(0, stops.indexOf(value))
  const n = stops.length
  const pct = n > 1 ? (i / (n - 1)) * 100 : 0

  const fromX = x => {
    const r = rail.current.getBoundingClientRect()
    let f = (x - r.left) / r.width
    if (isRtl()) f = 1 - f
    return Math.max(0, Math.min(n - 1, Math.round(f * (n - 1))))
  }
  const set = j => { if (stops[j] !== value) { tick(); onChange(stops[j]) } }
  const down = e => {
    if (e.button > 0) return
    rail.current.setPointerCapture?.(e.pointerId)
    setDrag(true); holdSwipes(true); set(fromX(e.clientX))
  }
  const move = e => { if (drag) set(fromX(e.clientX)) }
  const up = () => { if (drag) { setDrag(false); holdSwipes(false); bump('soft') } }
  const key = e => {
    const fwd = isRtl() ? -1 : 1
    const step = { ArrowRight: fwd, ArrowLeft: -fwd, ArrowUp: 1, ArrowDown: -1 }[e.key]
    if (e.key === 'Home') { e.preventDefault(); set(0); return }
    if (e.key === 'End') { e.preventDefault(); set(n - 1); return }
    if (!step) return
    e.preventDefault(); set(Math.max(0, Math.min(n - 1, i + step)))
  }

  return (
    <div className={`snap ${drag ? 'is-drag' : ''}`}>
      <div ref={rail} className="snap-rail" role="slider" tabIndex={0} aria-label={ariaLabel}
        aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={i} aria-valuetext={valueText}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
        style={{ '--p': `${pct}%` }}>
        <div className="snap-track"><div className="snap-fill" /></div>
        {stops.map((s, j) => (
          <span key={String(s)} className={`snap-dot ${j <= i ? 'is-past' : ''}`} style={{ insetInlineStart: `${(j / (n - 1)) * 100}%` }} />
        ))}
        <div className="snap-thumb" aria-hidden>
          <m.div className="snap-thumb-in" key={i} initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={SPRING}>
            {thumb(value)}
          </m.div>
        </div>
      </div>
      <div className="snap-labels" aria-hidden>
        {stops.map((s, j) => (
          <button key={String(s)} tabIndex={-1} className={j === i ? 'is-on' : ''} style={{ insetInlineStart: `${(j / (n - 1)) * 100}%` }}
            onClick={() => set(j)}>{stopLabel(s)}</button>
        ))}
      </div>
    </div>
  )
}

// ── Picker row → a bottom sheet with a wheel (topics) ─────────────────────────────────────
export function WheelSheetRow({ title, values, value, onChange, label, done }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const show = () => { tick(); setDraft(value); setOpen(true) }
  const close = () => { setOpen(false); if (draft !== value) onChange(draft) }
  return (
    <>
      <button className="pick-row" onClick={show} aria-haspopup="dialog">
        <span className="pick-row-title">{title}</span>
        <span className="pick-row-value">{label(value)}</span>
        <span className="pick-row-chev" aria-hidden>⌄</span>
      </button>
      <AnimatePresence>
        {open && <Sheet key="s" title={title} onClose={close} footer={<button className="btn" onClick={close}>{done}</button>}>
          <Wheel values={values} value={draft} onChange={setDraft} label={label} ariaLabel={title} itemH={44} rows={5} className="wheel-wide" />
        </Sheet>}
      </AnimatePresence>
    </>
  )
}

// A bottom sheet on <body> (a screen's slide-in would trap a fixed sheet). Telegram's back and Esc close it.
export function Sheet({ title, onClose, footer, className = '', children }) {
  useBack(onClose, true, { over: true })
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return createPortal(
    <m.div className="pick-back" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <m.div className={`pick-sheet ${className}`} role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 38 }}>
        <div className="pick-grab" aria-hidden />
        <h3 className="qs-title">{title}</h3>
        <div className="pick-body">{children}</div>
        {footer}
      </m.div>
    </m.div>, document.body)
}
