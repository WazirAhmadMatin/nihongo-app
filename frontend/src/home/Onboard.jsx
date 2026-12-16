// The first run, right after joining the channel: four short screens before Home.
//   0. Can you read hiragana? "Not yet" and "a little" put the alphabet first (goal: kana).
//   1. Goal: a Japanese train line, Kana → N5 → N4 → N3 → N2 → N1, and the exam date.
//   2. First win: one word (猫) with its sound and a celebration, before any rules.
//   3. Plan: minutes a day on a dial, "N5 in X months", and the bot's reminder time.
// The answers go to POST /onboard; the first word waits in the first review.
import { useEffect, useMemo, useRef, useState } from 'react'
import { m, AnimatePresence } from 'motion/react'
import { useT } from '../i18n'
import { api } from '../api'
import { useFocus, useBack } from '../hooks/useTelegram'
import { play, CAN } from '../WordVoice'
import CatClip from '../CatClip'
import Lottie from '../Lottie'
import Icon from '../Icon'
import { OB } from './strings'
import './onboard.css'

const GOALS = ['kana', 'N5', 'N4', 'N3', 'N2', 'N1']
const MINUTES = [5, 10, 15, 20, 30]
const FIRST = { id: 'N5-0603', kanji: '猫', reading: 'ねこ', en: 'cat', fa: 'گربه' }
// the line on the map (viewBox 300 × 320): where each station sits
const STATION = { kana: [58, 292], N5: [58, 222], N4: [104, 166], N3: [168, 140], N2: [226, 92], N1: [226, 30] }

// JLPT is held on the first Sunday of July and of December
export function examDates(from = new Date(), n = 4) {
  const out = []
  for (let y = from.getFullYear(); out.length < n; y++) {
    for (const mo of [6, 11]) {
      const d = new Date(y, mo, 1)
      d.setDate(1 + ((7 - d.getDay()) % 7))
      if (d > from && out.length < n) out.push(d)
    }
  }
  return out
}
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function TrainLine({ goal, onPick, lang }) {
  const s = OB[lang]
  const start = goal === 'kana' ? 'kana' : 'N5'
  const on = k => GOALS.indexOf(k) <= GOALS.indexOf(goal) && GOALS.indexOf(k) >= GOALS.indexOf(start)
  const seg = (a, b) => {
    const [x1, y1] = STATION[a], [x2, y2] = STATION[b]
    const mx = a === 'kana' || a === 'N2' ? x1 : (x1 + x2) / 2
    return `M${x1} ${y1} C${mx} ${(y1 + y2) / 2} ${mx} ${(y1 + y2) / 2} ${x2} ${y2}`
  }
  const [sx, sy] = STATION[start]
  return (
    <div className="line-map" dir="ltr">
      <svg viewBox="0 0 300 320" className="line-svg" aria-hidden="true">
        {/* other lines of the network, faint */}
        <path d="M-10 90 C40 80 70 70 100 110 C120 140 110 170 104 166" className="line-other" />
        <path d="M300 220 C260 230 220 200 168 140" className="line-other" />
        <circle cx="40" cy="84" r="4" className="line-other-dot" /><circle cx="100" cy="112" r="4" className="line-other-dot" />
        {GOALS.slice(0, -1).map((a, i) => {
          const b = GOALS[i + 1]
          return <path key={a} d={seg(a, b)} className={`line-seg ${on(a) && on(b) ? 'is-on' : ''}`} style={{ '--c': `var(--${b})` }} />
        })}
      </svg>
      {GOALS.map(k => {
        const [x, y] = STATION[k]
        return (
          <button key={k} className={`station ${goal === k ? 'is-goal' : ''} ${on(k) ? 'is-on' : ''} ${k === start ? 'is-start' : ''}`}
            style={{ left: `${(x / 300) * 100}%`, top: `${(y / 320) * 100}%`, '--c': `var(--${k === 'kana' ? 'KANA' : k})` }}
            onClick={() => onPick(k)} aria-pressed={goal === k} aria-label={k === 'kana' ? `${s.kana}: ${s.kanaSub}` : s.jlpt(k)}>
            <i className="station-dot" />
            <span className="station-name">{k === 'kana' ? s.kana : k}</span>
          </button>
        )
      })}
      <m.div className="next-stop" key={start} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
        style={{ left: `${(sx / 300) * 100}%`, top: `${(sy / 320) * 100}%` }}>
        <Icon name="train" size={22} className="next-train" />
        <span className="next-bubble" dir={lang === 'fa' ? 'rtl' : 'ltr'}><small>{s.nextStop}</small><b>{start === 'kana' ? s.alphabet : s.jlpt('N5')}</b></span>
      </m.div>
    </div>
  )
}

function ReadStep({ onPick }) {
  const { lang } = useT()
  const s = OB[lang]
  const opts = [['yes', 'N5', s.readYes, s.readYesSub], ['little', 'kana', s.readLittle, s.readLittleSub], ['no', 'kana', s.readNo, s.readNoSub]]
  return (
    <>
      <h1 className="ob-title">{s.readTitle}</h1>
      <div className="ob-read jp" lang="ja" dir="ltr" aria-hidden="true">あいうえお</div>
      <p className="ob-route">{s.readSub}</p>
      <div className="ob-choices">
        {opts.map(([k, goal, label, sub]) => (
          <button key={k} className="step ob-choice" onClick={() => onPick(goal)}>
            <span className="step-text"><b>{label}</b><span>{sub}</span></span>
            <Icon name="chev" size={18} className="step-chev" />
          </button>
        ))}
      </div>
    </>
  )
}

function GoalStep({ goal, setGoal, exam, setExam, onNext }) {
  const { lang } = useT()
  const s = OB[lang]
  const dates = useMemo(() => examDates(), [])
  const fmt = d => d.toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  const start = goal === 'kana' ? s.alphabet : 'N5'
  return (
    <>
      <h1 className="ob-title">{s.goalTitle}</h1>
      <TrainLine goal={goal} onPick={g => { window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.(); setGoal(g) }} lang={lang} />
      <p className="ob-route">{goal === 'kana' ? s.kanaSub : s.route('N5', goal)}</p>
      <label className="ob-row">
        <Icon name="calendar" size={20} />
        <span>{s.examDate}</span>
        <select value={exam} onChange={e => setExam(e.target.value)}>
          <option value="">{s.noDate}</option>
          {dates.map(d => <option key={iso(d)} value={iso(d)}>{fmt(d)}</option>)}
        </select>
      </label>
      <button className="btn btn-coral ob-go" onClick={onNext}>{s.go(start)} ⚡</button>
    </>
  )
}

function FirstWin({ onNext, kanaFirst }) {
  const { lang } = useT()
  const s = OB[lang]
  const [heard, setHeard] = useState(false)
  const [won, setWon] = useState(false)
  const t = useRef(null)
  useEffect(() => () => clearTimeout(t.current), [])
  function hear() {
    if (CAN) play(FIRST.id, 'word')
    setHeard(true)
    clearTimeout(t.current)
    t.current = setTimeout(() => {
      setWon(true)
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success')
    }, 1300)
  }
  return (
    <>
      <h1 className="ob-title">{s.firstTitle}</h1>
      <div className="first-card">
        {/* someone who can't read yet sees the word in hiragana, the alphabet they are about to learn */}
        <div className="first-kanji jp" lang="ja">{kanaFirst ? FIRST.reading : FIRST.kanji}</div>
        {!kanaFirst && <div className="first-reading jp" lang="ja">{FIRST.reading}</div>}
        <div className="first-meaning">{lang === 'fa' ? FIRST.fa : FIRST.en}</div>
      </div>
      <button className={`first-hear ${heard ? 'is-on' : ''}`} onClick={hear}>
        <span className="wave" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ '--h': `${30 + ((i * 37) % 70)}%`, '--d': `${i * 45}ms` }} />)}</span>
        <span className="first-hear-label">{s.tapHear} <Icon name="sound" size={18} /></span>
      </button>
      {!CAN && !won && <button className="btn-text ob-skip" onClick={hear}>{s.noSound}</button>}
      <AnimatePresence>
        {won && (
          <m.div className="first-won" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
            <div className="first-cat"><CatClip name="cat_dance" size={210} /><Lottie name="burst" size={280} className="first-fx" /></div>
            <p className="first-banner">{s.learned}</p>
            <button className="btn" onClick={onNext}>{s.keepGoing}</button>
          </m.div>
        )}
      </AnimatePresence>
    </>
  )
}

// Minutes a day on a round dial: drag around it, or use the − and + buttons
function Dial({ value, onChange, s, num }) {
  const ref = useRef(null)
  const i = MINUTES.indexOf(value)
  const frac = (i + 1) / MINUTES.length
  const R = 88, C = 2 * Math.PI * R
  function fromPoint(e) {
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX ?? e.touches?.[0]?.clientX) - (r.left + r.width / 2)
    const y = (e.clientY ?? e.touches?.[0]?.clientY) - (r.top + r.height / 2)
    let a = Math.atan2(x, -y) / (2 * Math.PI)
    if (a < 0) a += 1
    const k = Math.min(MINUTES.length - 1, Math.max(0, Math.round(a * MINUTES.length) - 1))
    if (MINUTES[k] !== value) { window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.(); onChange(MINUTES[k]) }
  }
  const step = d => { const k = Math.min(MINUTES.length - 1, Math.max(0, i + d)); onChange(MINUTES[k]) }
  return (
    <div className="dial-wrap">
      <button className="dial-step" onClick={() => step(-1)} aria-label={s.less} disabled={i === 0}>−</button>
      <div className="dial" ref={ref} role="slider" aria-valuemin={5} aria-valuemax={30} aria-valuenow={value} tabIndex={0}
        onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') step(1); if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') step(-1) }}
        onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); fromPoint(e) }}
        onPointerMove={e => { if (e.buttons) fromPoint(e) }}>
        <svg viewBox="0 0 220 220" aria-hidden="true">
          {Array.from({ length: 60 }, (_, k) => {
            const a = (k / 60) * 2 * Math.PI
            const r1 = k % 12 === 0 ? 62 : 66
            return <line key={k} x1={110 + Math.sin(a) * r1} y1={110 - Math.cos(a) * r1} x2={110 + Math.sin(a) * 72} y2={110 - Math.cos(a) * 72} className="dial-tick" />
          })}
          <circle cx="110" cy="110" r={R} className="dial-track" />
          <circle cx="110" cy="110" r={R} className="dial-fill" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 110 110)" />
          <circle cx={110 + Math.sin(frac * 2 * Math.PI) * R} cy={110 - Math.cos(frac * 2 * Math.PI) * R} r="9" className="dial-knob" />
        </svg>
        <div className="dial-center"><b>{num(value)}</b><small>{s.minPerDay}</small></div>
      </div>
      <button className="dial-step" onClick={() => step(1)} aria-label={s.more} disabled={i === MINUTES.length - 1}>+</button>
    </div>
  )
}

function PlanStep({ goal, minutes, setMinutes, remind, setRemind, onDone, busy, failed }) {
  const { lang, num } = useT()
  const s = OB[lang]
  const [counts, setCounts] = useState(null)
  useEffect(() => { api.levels().then(d => setCounts(Object.fromEntries(d.levels.map(l => [l.level, l.count])))).catch(() => {}) }, [])
  // the same sum as the server's home.estimate: every word up to the goal, at `minutes` new words a day
  const target = goal === 'kana' ? 'N5' : goal
  const months = counts && Math.max(1, Math.ceil(GOALS.slice(1, GOALS.indexOf(target) + 1).reduce((a, lv) => a + (counts[lv] || 0), 0)
    / minutes / 30 + (goal === 'kana' ? 0.5 : 0)))
  return (
    <>
      <h1 className="ob-title">{s.planTitle}</h1>
      <Dial value={minutes} onChange={setMinutes} s={s} num={num} />
      {months && <p className="eta" style={{ '--c': `var(--${target})` }}><b>{target}</b> {s.etaIn(num(months))}</p>}
      <label className="ob-row">
        <Icon name="bell" size={20} />
        <span>{s.reminder}</span>
        <input type="time" value={remind} onChange={e => setRemind(e.target.value)} />
        <button type="button" className={`ob-switch ${remind ? 'is-on' : ''}`} onClick={() => setRemind(remind ? '' : '20:00')}
          aria-pressed={!!remind} aria-label={s.reminder} />
      </label>
      <p className="ob-note">{remind ? s.reminderNote : s.reminderOff}</p>
      <button className="btn ob-go" onClick={onDone} disabled={busy}>{busy ? s.saving : s.start}</button>
      {failed && <p className="join-still" role="alert">{s.failed}</p>}
      <p className="ob-free">{s.freeNote}</p>
    </>
  )
}

export default function Onboard({ onDone }) {
  const { lang, num } = useT()
  const s = OB[lang]
  useFocus(true)
  const [step, setStep] = useState(0)
  const [goal, setGoal] = useState('N5')
  const [exam, setExam] = useState('')
  const [minutes, setMinutes] = useState(10)
  const [remind, setRemind] = useState('20:00')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => { window.scrollTo(0, 0) }, [step])
  useBack(() => setStep(n => Math.max(0, n - 1)), step > 0 && !busy)   // Telegram's back: the step before

  async function finish() {
    setBusy(true); setFailed(false)
    try {
      await api.onboard({ goal, minutes, reminder: remind || null, exam_date: exam || null })
      try { localStorage.setItem('guideSeen', '1') } catch { /* storage off */ }   // the rules come later, on "?"
      onDone(goal)
    } catch { setFailed(true); setBusy(false) }
  }

  return (
    <div className="onboard">
      <div className="ob-dots" aria-label={s.step(num(step + 1), num(4))}>
        {[0, 1, 2, 3].map(k => <i key={k} className={k <= step ? 'is-on' : ''} />)}
      </div>
      <m.div key={step} className="ob-step" initial={{ opacity: 0, x: lang === 'fa' ? -24 : 24 }} animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}>
        {step === 0 && <ReadStep onPick={g => { setGoal(g); setStep(1) }} />}
        {step === 1 && <GoalStep goal={goal} setGoal={setGoal} exam={exam} setExam={setExam} onNext={() => setStep(2)} />}
        {step === 2 && <FirstWin kanaFirst={goal === 'kana'} onNext={() => setStep(3)} />}
        {step === 3 && <PlanStep goal={goal} minutes={minutes} setMinutes={setMinutes} remind={remind} setRemind={setRemind}
          onDone={finish} busy={busy} failed={failed} />}
      </m.div>
    </div>
  )
}
