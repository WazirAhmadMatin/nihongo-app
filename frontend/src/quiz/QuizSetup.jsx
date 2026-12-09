// Quiz setup as pages, one choice per page:
//   1 type → 2 level → 3 words (all / missed, topic) → 4 questions, time, mistakes → start
// Tapping a card on pages 1–2 moves on by itself; swipe or Back/Next to move freely.
// "Same as last time" on page 1 starts straight away with the previous settings.
import { useState, useEffect, useRef } from 'react'
import { api } from '../api'
import { useFocus } from '../hooks/useTelegram'
import { Art } from '../art'
import { HeartRow, useCountdown, fmtWait } from './Hearts'
import { LEVELS, levelLabel, Seg, useOpenLevels } from '../levels'
import LevelPath from '../badges/LevelPath'
import { useT } from '../i18n'
import Icon from '../Icon'
import { Glyph } from '../badges/BadgeArt'
import { TIMER_MODES, timerMode } from '../badges/badges'

export const MODES = ['meaning', 'reverse', 'reading', 'cloze']
const GLYPH = { meaning: 'quiz_meaning', reverse: 'quiz_reverse', reading: 'quiz_reading', cloze: 'quiz_cloze' }
const STEPS = ['qWhat', 'qLevel', 'qWords', 'qSession']

export function loadLast() {
  try { const s = JSON.parse(localStorage.getItem('quizLast')); return s && MODES.includes(s.mode) ? s : null } catch { return null }
}

function Option({ selected, onClick, glyph, title, sub, aside, locked = false }) {
  return (
    <button className={`option ${locked ? 'is-locked' : ''}`} aria-pressed={selected} onClick={onClick} disabled={locked}>
      {glyph && <span className="option-glyph" aria-hidden>{glyph}</span>}
      <span className="option-main"><b>{title}</b>{sub && <span>{sub}</span>}</span>
      {aside && <span className="option-aside">{aside}</span>}
      <span className={`check-dot ${selected ? 'on' : ''}`} aria-hidden>{selected && <Icon name="check" size={15} stroke={3} />}</span>
    </button>
  )
}

// Your hearts before a quiz, and when the next one comes back
function HeartsLine({ h }) {
  const { t } = useT()
  const left = useCountdown(h.next_in ?? null)
  return (
    <div className="hearts-line">
      <HeartRow hearts={h.hearts} max={h.max} small />
      <span>{h.hearts >= h.max ? t('heartsFull') : t('nextHeartIn', fmtWait(left, t))}</span>
    </div>
  )
}

export default function QuizSetup({ settings, onChange, onStart, loading, hearts }) {
  const { mode, level, topic, missed, count, retry, timeLimit } = settings
  const set = (k, v) => onChange({ ...settings, [k]: v })
  const [step,   setStep]   = useState(0)
  const open = useOpenLevels()
  useFocus(step > 0)               // the steps' Next button sits where the tab bar is: no tabs to hit by mistake
  const [dir,    setDir]    = useState('fwd')
  const [topics, setTopics] = useState([])
  const [prog,   setProg]   = useState(null)
  const [counts, setCounts] = useState({})
  const [saved] = useState(loadLast)
  // "Same as last time" only when that quiz can still be played (its level is open; "mixed" needs two)
  const last = saved && (saved.level ? open.includes(saved.level) : saved.missed || open.length > 1) ? saved : null
  const advance = useRef(null)
  const touch   = useRef(null)
  const { t, num, fa, lang } = useT()

  useEffect(() => () => clearTimeout(advance.current), [])
  useEffect(() => {
    api.levels().then(d => setCounts(Object.fromEntries(d.levels.map(l => [l.level, l.count])))).catch(() => {})
  }, [])
  useEffect(() => {
    setProg(null)
    api.quizProgress({ level, topic: missed ? null : topic, mode }).then(setProg).catch(() => {})
  }, [level, topic, mode, missed])
  useEffect(() => {
    setTopics([])
    if (!level) return
    api.topics(level).then(d => setTopics(d.topics)).catch(() => {})
  }, [level])

  function go(to) {
    if (to < 0 || to >= STEPS.length) return
    clearTimeout(advance.current)
    setDir(to > step ? 'fwd' : 'back')
    setStep(to)
    window.scrollTo(0, 0)
    window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.()
  }
  // pick on a one-choice page, then move on after a beat so the tick is seen
  function pick(next) {
    onChange(next)
    clearTimeout(advance.current)
    advance.current = setTimeout(() => go(step + 1), 260)
  }

  // swipe between pages (direction flips in Persian)
  const onTouchStart = e => { touch.current = [e.touches[0].clientX, e.touches[0].clientY] }
  const onTouchEnd = e => {
    if (!touch.current) return
    const dx = e.changedTouches[0].clientX - touch.current[0], dy = e.changedTouches[0].clientY - touch.current[1]
    touch.current = null
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return
    const forward = fa ? dx > 0 : dx < 0
    go(step + (forward ? 1 : -1))
  }

  const describe = s => [t(`modes.${s.mode}`)[0], levelLabel(s.level, t), t('nQuestions', s.count), timerMode(s.timeLimit || 0, lang).name].join(fa ? '، ' : ', ')
  const allCount = open.reduce((a, l) => a + (counts[l] || 0), 0)       // "all" = the open levels

  let body
  if (step === 0) body = (
    <div className="options">
      {last && (
        <button className="option quick" onClick={() => onStart(last)} disabled={loading}>
          <span className="option-glyph" aria-hidden><Icon name="quiz" size={22} /></span>
          <span className="option-main"><b>{t('lastTime')}</b><span>{describe(last)}</span></span>
          <Icon name="chev" className="flip" />
        </button>
      )}
      {MODES.map(m => (
        <Option key={m} selected={mode === m} glyph={<Art id={GLYPH[m]} size={44} className="mode-art" />} title={t(`modes.${m}`)[0]} sub={t(`modes.${m}`)[1]}
          onClick={() => pick({ ...settings, mode: m })} />
      ))}
    </div>
  )
  else if (step === 1) body = (
    <div className="options">
      {LEVELS.filter(l => l || open.length > 1).map(l => {      // "mixed" only when there's more than one
        const locked = !!l && !open.includes(l)
        return (
          <Option key={String(l)} selected={level === l} locked={locked}
            glyph={<span className="lv-badge" style={{ '--lv': l ? `var(--${l})` : 'var(--accent)' }}>{locked ? <Art id="icon_lock" size={24} /> : l || '★'}</span>}
            title={l ? levelLabel(l, t) : t('levelDesc.all')} sub={l ? t('levelDesc')[l] : null}
            aside={locked ? t('lockedLevel') : (l ? counts[l] : allCount) ? t('nWords', l ? counts[l] : allCount) : null}
            onClick={() => pick({ ...settings, level: l, topic: null })} />
        )
      })}
      {open.length < LEVELS.filter(Boolean).length && <LevelPath />}
    </div>
  )
  else if (step === 2) body = (
    <>
      <div className="options">
        <Option selected={!missed} glyph={<Icon name="book" />} title={t('allWords')} onClick={() => set('missed', false)} />
        <Option selected={missed} glyph={<Icon name="target" />} title={t('onlyMissed')} onClick={() => set('missed', true)} />
      </div>
      {topics.length > 0 && !missed && (
        <div className="group" style={{ marginTop: 14 }}>
          <label className="row">
            <div className="row-main"><div className="row-title">{t('topic')}</div></div>
            <select value={topic ?? ''} onChange={e => set('topic', e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">{t('anyTopic')}</option>
              {topics.map(tp => <option key={tp.topic_no} value={tp.topic_no}>{fa ? tp.topic_ja : `${tp.topic_ja}（${tp.topic_en}）`}</option>)}
            </select>
          </label>
        </div>
      )}
      {prog && prog.total > 0 && (
        <p className="note">
          {missed ? t('toFix', prog.missed)
            : prog.seen >= prog.total ? t('metAll', prog.total) : t('metSome', prog.seen, prog.total)}
        </p>
      )}
    </>
  )
  else body = (
    <>
      <h3 className="mini-title">{t('questions')}</h3>
      <Seg options={[5, 10, 20]} value={count} onChange={n => set('count', n)} label={num} />

      <h3 className="mini-title">{t('timePerQ')}</h3>
      <div className="options compact">
        {TIMER_MODES.map(m => {
          const tm = timerMode(m.secs, lang)
          return (
            <Option key={m.secs} selected={timeLimit === m.secs} glyph={<Glyph id={m.glyph} size={36} />}
              title={tm.name} sub={tm.sub} aside={m.secs ? t('secs', m.secs) : t('noLimit')}
              onClick={() => set('timeLimit', m.secs)} />
          )
        })}
      </div>
      <p className="note">{t('timeoutNote')}</p>

      <h3 className="mini-title">{t('whenWrong')}</h3>
      <div className="options">
        <Option selected={!retry} title={t('showAnswer')} onClick={() => set('retry', false)} />
        <Option selected={retry} title={t('tryAgain')} sub={t('tryAgainSub')} onClick={() => set('retry', true)} />
      </div>
    </>
  )

  const lastStep = step === STEPS.length - 1
  return (
    <div className="screen wizard" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="wizard-head">
        <div className="dots" role="tablist" aria-label={t('stepOf', step + 1, STEPS.length)}>
          {STEPS.map((s, i) => (
            <button key={s} role="tab" aria-selected={i === step} aria-label={t(s)} className={i < step ? 'done' : ''}
              onClick={() => go(i)} />
          ))}
        </div>
        <span className="muted">{t('stepOf', step + 1, STEPS.length)}</span>
      </div>
      {hearts && <HeartsLine h={hearts} />}

      <div key={step} className={`step step-${dir}`}>
        <h2 className="step-title">{t(STEPS[step])}</h2>
        {body}
      </div>

      <div className="wizard-foot">
        {step > 0 && (
          <button className="btn-plain back-btn" onClick={() => go(step - 1)} aria-label={t('back')}>
            <Icon name="chev" className="flip-back" />
          </button>
        )}
        {lastStep
          ? <button className="btn" onClick={() => onStart()} disabled={loading}><Icon name="quiz" />{loading ? t('starting') : t('startQuiz')}</button>
          : <button className="btn" onClick={() => go(step + 1)}>{t('next')}<Icon name="chev" className="flip" /></button>}
      </div>
    </div>
  )
}
