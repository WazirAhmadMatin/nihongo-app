// Quiz setup: one Start button with sensible settings; "Customize" opens every choice (and stays
// open for people who used it), the most used first.
//   type (4 pictures) · level (chips; locked ones explain how to open them) · words (all / missed,
//   topic) · length · timer · what happens on a mistake · Start (always in reach, with a summary).
// "Same as last time" at the top starts straight away with the previous settings.
import { useState, useEffect } from 'react'
import { api } from '../api'
import { Art } from '../art'
import { HeartRow, useCountdown, fmtWait } from './Hearts'
import { LEVELS, levelLabel, Seg, useOpenLevels } from '../levels'
import LevelPath from '../badges/LevelPath'
import { useT } from '../i18n'
import Icon from '../Icon'
import { Glyph } from '../badges/BadgeArt'
import { TIMER_MODES, timerMode } from '../badges/badges'
import { quizPaw, PAW_FROM } from '../paw'

export const MODES = ['meaning', 'reverse', 'reading', 'cloze']
const GLYPH = { meaning: 'quiz_meaning', reverse: 'quiz_reverse', reading: 'quiz_reading', cloze: 'quiz_cloze' }

export function loadLast() {
  try {
    const s = JSON.parse(localStorage.getItem('quizLast'))
    if (!s || !MODES.includes(s.mode)) return null
    if (!TIMER_MODES.some(m => m.secs === (s.timeLimit || 0))) s.timeLimit = 20      // an old timer (30 s): the slowest one now
    return s
  } catch { return null }
}

// Your hearts before a quiz, and when the next one comes back
function HeartsLine({ h, hint = true }) {
  const { t } = useT()
  const left = useCountdown(h.next_in ?? null)
  return (
    <div className="hearts-line">
      <HeartRow hearts={h.hearts} max={h.max} small />
      <span>{h.hearts >= h.max ? t('heartsFull') : t('nextHeartIn', fmtWait(left, t))}</span>
      {(hint || h.hearts <= 0) && <p className="hearts-hint">{h.hearts > 0 ? t('heartsHint') : t('heartsNeedOne')}</p>}
    </div>
  )
}

function Section({ title, children, note }) {
  return (
    <section className="qs-section">
      <h3 className="qs-title">{title}</h3>
      {children}
      {note && <p className="qs-note">{note}</p>}
    </section>
  )
}

export default function QuizSetup({ settings, onChange, onStart, loading, hearts }) {
  const { mode, level, topic, missed, count, retry, timeLimit } = settings
  const set = (k, v) => onChange({ ...settings, [k]: v })
  const open = useOpenLevels()
  const [topics, setTopics] = useState([])
  const [prog,   setProg]   = useState(null)
  const [counts, setCounts] = useState({})
  const [lockedTap, setLockedTap] = useState(null)        // a locked level was tapped: say how to open it
  const [saved] = useState(loadLast)
  const [custom, setCustom] = useState(() => { try { return !!localStorage.getItem('quizCustom') } catch { return false } })
  const customize = on => { tick(); setCustom(on); try { on ? localStorage.setItem('quizCustom', '1') : localStorage.removeItem('quizCustom') } catch { /* storage off */ } }
  // "Same as last time" only when that quiz can still be played (its level is open; "mixed" needs two)
  const last = saved && (saved.level ? open.includes(saved.level) : saved.missed || open.length > 1) ? saved : null
  const { t, num, fa, lang } = useT()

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

  const tick = () => window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.()
  const choose = patch => { tick(); setLockedTap(null); onChange({ ...settings, ...patch }) }
  const sep = fa ? '، ' : ', '
  const describe = s => [t(`modes.${s.mode}`)[0], levelLabel(s.level, t), t('nQuestions', s.count), timerMode(s.timeLimit || 0, lang).name].join(sep)
  const allCount = open.reduce((a, l) => a + (counts[l] || 0), 0)       // "all" = the open levels
  const levels = LEVELS.filter(l => l || open.length > 1)                // "mixed" only when there's more than one
  const tm = timerMode(timeLimit || 0, lang)
  const words = level ? counts[level] : allCount
  const met = prog && prog.total > 0 && (missed ? t('toFix', prog.missed)
    : prog.seen >= prog.total ? t('metAll', prog.total) : t('metSome', prog.seen, prog.total))

  return (
    <div className="screen qsetup">
      {hearts && <HeartsLine h={hearts} hint={custom} />}   {/* the quick-quiz note already says how hearts work */}

      {last && (
        <button className="option quick" onClick={() => onStart(last)} disabled={loading}>
          <span className="option-glyph" aria-hidden><Icon name="quiz" size={22} /></span>
          <span className="option-main"><b>{t('lastTime')}</b><span>{describe(last)}</span></span>
          <Icon name="chev" className="flip" />
        </button>
      )}

      {!custom && (
        <section className="qs-simple">
          <p className="qs-simple-text">{t('quickQuizNote')}</p>
          <button className="btn-plain qs-custom" onClick={() => customize(true)}><Icon name="gear" size={18} />{t('customizeQuiz')}</button>
        </section>
      )}
      {custom && <>
      <button className="btn-text qs-custom-off" onClick={() => customize(false)}>{t('simpleQuiz')}</button>
      <Section title={t('qWhat')}>
        <div className="qtype-grid" role="radiogroup" aria-label={t('qWhat')}>
          {MODES.map(m => (
            <button key={m} className="qtype" role="radio" aria-checked={mode === m} onClick={() => choose({ mode: m })}>
              <Art id={GLYPH[m]} size={52} className="qtype-art" />
              <b>{t(`modes.${m}`)[0]}</b>
              <span>{t(`modes.${m}`)[1]}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title={t('qLevel')} note={lockedTap ? null : words ? [t('nWords', words), met].filter(Boolean).join(' · ') : met}>
        <div className="chips" role="radiogroup" aria-label={t('qLevel')}>
          {levels.map(l => {
            const locked = !!l && !open.includes(l)
            return (
              <button key={String(l)} role="radio" aria-checked={!locked && level === l}
                className={`chip-lv ${locked ? 'is-locked' : ''}`} style={{ '--lv': l ? `var(--${l})` : 'var(--accent)' }}
                onClick={() => locked ? (tick(), setLockedTap(l)) : choose({ level: l, topic: null })}>
                {locked && <Art id="icon_lock" size={16} />}{l ? l : t('levelDesc.all')}
              </button>
            )
          })}
        </div>
        {lockedTap && <LevelPath compact level={lockedTap} />}
      </Section>

      <Section title={t('qWords')}>
        <Seg options={[false, true]} value={!!missed} onChange={v => choose({ missed: v })}
          label={v => v ? t('onlyMissed') : t('allWords')} />
        {topics.length > 0 && !missed && (
          <div className="group" style={{ marginTop: 10 }}>
            <label className="row">
              <div className="row-main"><div className="row-title">{t('topic')}</div></div>
              <select value={topic ?? ''} onChange={e => set('topic', e.target.value === '' ? null : Number(e.target.value))}>
                <option value="">{t('anyTopic')}</option>
                {topics.map(tp => <option key={tp.topic_no} value={tp.topic_no}>{fa ? tp.topic_ja : `${tp.topic_ja}（${tp.topic_en}）`}</option>)}
              </select>
            </label>
          </div>
        )}
      </Section>

      <Section title={t('questions')}>
        <Seg options={[5, 10, 20]} value={count} onChange={n => choose({ count: n })} label={num} />
      </Section>

      <Section title={t('timePerQ')} note={`${tm.sub}. ${timeLimit ? t('timeoutNote') : ''}`.trim()}>
        <div className="timer-row" role="radiogroup" aria-label={t('timePerQ')}>
          {TIMER_MODES.map(m => (
            <button key={m.secs} className="timer-card" role="radio" aria-checked={timeLimit === m.secs}
              onClick={() => choose({ timeLimit: m.secs })}>
              <Glyph id={m.glyph} size={44} />
              <b>{timerMode(m.secs, lang).name.replace(/ Mode$|^حالت /, '')}</b>
              <span>{m.secs ? t('secs', m.secs) : t('noLimit')}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title={t('whenWrong')} note={retry ? t('tryAgainSub') : null}>
        <Seg options={[false, true]} value={!!retry} onChange={v => choose({ retry: v })}
          label={v => v ? t('tryAgain') : t('showAnswer')} />
      </Section>

      <p className="qs-paw"><Art id="icon_paw" size={22} />
        <span>{t('pawPreview', num(quizPaw(PAW_FROM, count, timeLimit || 0).points), num(quizPaw(100, count, timeLimit || 0).points))}</span></p>
      </>}

      <div className="qs-foot">
        <button className="btn qs-start" onClick={() => onStart()} disabled={loading}>
          <span className="qs-start-main"><Icon name="quiz" />{loading ? t('starting') : t('startQuiz')}</span>
          <small className="qs-summary" aria-live="polite">{describe(settings)}</small>
        </button>
      </div>
    </div>
  )
}
