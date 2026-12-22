// The manga page of a played grammar lesson (data/grammar/scenes.txt): three panels, then a last one
// whose bubble stays empty until the learner has built the line. Our own cats and places, in black and
// white; only our hero is in colour. Panels are read right to left, like any manga.
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import CatSprite from '../CatSprite'
import Jp from './Jp'
import { GS } from './strings'

const PLACES = Object.fromEntries(Object.entries(
  import.meta.glob('../assets/manga/*.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.split('/').pop().slice(0, -5), url]))

// The phrases of a line; a bubble may break between them, never inside one
export const Phrases = ({ line }) => line.map((segs, i) => <span key={i} className="mg-phrase"><Jp segs={segs} /></span>)

function Bubble({ x, side, open, onTap }) {
  return (
    <button type="button" className={`mg-bubble from-${side}`} aria-expanded={open} onClick={onTap}>
      <Phrases line={x.line} />
    </button>
  )
}

function Panel({ x, wide, open, onTap }) {
  const { lang } = useT()
  const [bg, sign] = x.bg.split(' ')
  const src = PLACES[bg]
  return (
    <div className={`mg-panel ${wide ? 'is-wide' : ''} ${src ? 'has-place' : 'has-dots'}`}>
      {src && <img className="mg-place" src={src} alt="" />}
      {bg === 'noren' && <div className="mg-noren jp" lang="ja" aria-hidden="true">
        {[...(sign === 'tea' ? 'お茶どうぞ' : 'らーめん')].map((c, i) => <b key={i}>{c}</b>)}</div>}
      <CatSprite name={x.sprite} frame={x.frame} size={wide ? 112 : 88} className={`mg-cat is-${x.who} at-${x.side}`} />
      <Bubble x={x} side={x.side} open={open} onTap={onTap} />
      {open && <span className="mg-tr" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{lang === 'fa' ? x.fa : x.en}</span>}
    </div>
  )
}

// Speed lines around the last panel's middle
const RAYS = Array.from({ length: 46 }, (_, i) => {
  const a = (i / 46) * Math.PI * 2 + (i % 3) * 0.03, w = 0.018 + (i % 4) * 0.008, r = 88 + ((i * 37) % 26)
  const at = (q, t, sx = 1, sy = 1) => `${(180 + Math.cos(t) * q * sx).toFixed(1)} ${(100 + Math.sin(t) * q * sy).toFixed(1)}`
  return `M${at(r, a, 1.25, 0.72)}L${at(420, a - w)}L${at(420, a + w)}Z`
}).join('')
const Rays = () => <svg className="mg-rays" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d={RAYS} /></svg>

const Ramen = () => (
  <svg className="mg-prop is-ramen" viewBox="0 0 112 104" aria-hidden="true">
    <path d="M38 30q-8-9 0-17t0-13M58 28q-8-9 0-17t0-13M78 30q-8-9 0-17t0-13" fill="none" stroke="#999" strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="56" cy="52" rx="50" ry="15" fill="#fff" stroke="#111" strokeWidth="2.6" />
    <ellipse cx="56" cy="53" rx="43" ry="11" fill="#f3c46b" stroke="#111" strokeWidth="1.6" />
    <path d="M20 53q8-7 16 0t16 0 16 0 16 0M28 58q8-6 16 0t16 0 16 0" fill="none" stroke="#fff3cc" strokeWidth="3" />
    <circle cx="40" cy="49" r="8.5" fill="#fff" stroke="#111" strokeWidth="1.6" />
    <path d="M37 49a3 3 0 1 1 3 3" fill="none" stroke="#ef5f7a" strokeWidth="2" />
    <ellipse cx="70" cy="49" rx="10" ry="7" fill="#fff" stroke="#111" strokeWidth="1.6" /><circle cx="70" cy="49" r="4" fill="#f2a14f" />
    <path d="M84 56V36l12 2v16z" fill="#26332c" stroke="#111" strokeWidth="1.4" />
    <path d="M6 54q4 40 34 44h32q30-4 34-44-50 26-100 0z" fill="#d9413f" stroke="#111" strokeWidth="2.6" />
    <path d="M18 72q38 16 76 0" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="7 5" />
  </svg>
)
const Fish = () => (
  <svg className="mg-prop is-fish" viewBox="0 0 150 90" aria-hidden="true">
    <path d="M104 45l38-30q-8 30 0 60z" fill="#5aaaff" stroke="#111" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M52 16q18-18 40-8l-4 14z" fill="#5aaaff" stroke="#111" strokeWidth="2.6" strokeLinejoin="round" />
    <path d="M6 48Q28 10 66 13q32 3 48 32-18 32-50 33Q26 80 6 48z" fill="#8cc6ff" stroke="#111" strokeWidth="2.6" />
    <path d="M8 50q28 14 60 12 28-2 45-16-18 31-49 32Q28 79 8 50z" fill="#e8f4ff" />
    <path d="M42 20q14 26 0 54M66 30q8 7 0 14M82 32q8 7 0 14M74 48q8 7 0 14" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" />
    <circle cx="26" cy="40" r="6" fill="#fff" stroke="#111" strokeWidth="2" /><circle cx="27" cy="40" r="2.6" fill="#111" />
    <path d="M10 55q8 3 13-2" fill="none" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M58 13q-6 36 2 66" fill="none" stroke="#e5484d" strokeWidth="7" /><path d="M58 14q-16-14-16-2 0 8 16 2 14-14 17-3 1 8-17 3z" fill="#e5484d" stroke="#111" strokeWidth="1.8" />
  </svg>
)
const burst = (x, y, r, n, color) => <g key={`${x}`} stroke={color} strokeWidth="3" strokeLinecap="round">
  {Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
    return <path key={i} d={`M${x + c * r * .35} ${y + s * r * .35}L${x + c * r * .78} ${y + s * r * .78}M${x + c * r} ${y + s * r}h.1`} /> })}</g>
const Fireworks = () => (
  <svg className="mg-sky" viewBox="0 0 360 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="360" height="200" fill="#151a24" />
    {burst(60, 82, 42, 14, '#ffd23f')}{burst(304, 84, 46, 16, '#ff7a93')}{burst(182, 104, 34, 12, '#5ee0cf')}
    <path d="M0 200v-20q60-14 120-6t120-2 120 0v28z" fill="#05070b" />
  </svg>
)

// The finished last panel: what is behind, and who is there
const ENDINGS = {
  fish: { cats: [['jump', 'neko', 'left']], extra: <Fish />, back: <Rays /> },
  ramen: { cats: [['jump', 'neko', 'left']], extra: <Ramen />, back: <Rays /> },
  fireworks: { cats: [['wave', 'neko', 'left'], ['jump', 'hai', 'right']], back: <Fireworks /> },
  run: { cats: [['jump', 'neko', 'left'], ['jump', 'hai', 'right']], back: <Rays /> },
  tea: { cats: [['tea', 'neko', 'left'], ['tea', 'hai', 'right']], back: null },
}

// done: the learner has built the last line
export default function Manga({ scene, done = false }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [open, setOpen] = useState(done ? 3 : null)        // the bubble whose meaning is shown
  const tap = i => setOpen(o => (o === i ? null : i))
  const last = useRef(null)
  // the ending is at the bottom of the page: on a small phone, bring it into view
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => last.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 450)
    return () => clearTimeout(t)
  }, [done])
  const end = ENDINGS[scene.last.picture]
  return (
    <div className="mg-page" dir="rtl">
      {scene.panels.map((x, i) => <Panel key={i} x={x} wide={i === 0} open={open === i} onTap={() => tap(i)} />)}
      <div ref={last} className={`mg-panel is-wide is-last ${done ? 'is-done' : ''}`}>
        {done ? <>
          {end.back}{end.extra}
          {end.cats.map(([name, who, side]) => <CatSprite key={who} name={name} size={128} className={`mg-cat is-${who} at-${side}`} />)}
          <Bubble x={scene.last} side="left" open={open === 3} onTap={() => tap(3)} />
          {open === 3 && <span className="mg-tr" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{lang === 'fa' ? scene.last.fa : scene.last.en}</span>}
        </> : <>
          <Rays />
          <CatSprite name="oops" frame={4} size={112} className="mg-cat is-shadow at-left" />
          <span className="mg-bubble is-empty from-left" role="img" aria-label={s.emptyBubble}>？？？</span>
        </>}
      </div>
    </div>
  )
}
