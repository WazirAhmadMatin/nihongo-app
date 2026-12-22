// Quiz setup as a game menu: tap a card and the quiz starts.
//   hearts pill · "Play again" (the last settings) · level switch (only with 2+ open levels) ·
//   five ready quizzes (Quick 10, Fix mistakes, Speed run, Reading drill, Grammar) · "Make my own quiz",
//   a sheet with every choice (type, level, topic, length, timer, on a mistake) and Start.
// The sheet's controls are in ./controls.jsx. It closes on every return (visit.js).
import { useState, useEffect } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { api } from '../api'
import { Art } from '../art'
import { useCountdown, fmtWait } from './Hearts'
import { levelLabel, useOpenLevels, LEVELS } from '../levels'
import LevelPath from '../badges/LevelPath'
import { useT, topicOf } from '../i18n'
import Icon from '../Icon'
import { Glyph } from '../badges/BadgeArt'
import { TIMER_MODES, timerMode } from '../badges/badges'
import { quizPaw, PAW_FROM } from '../paw'
import { visit } from '../visit'
import { navigate } from '../hooks/useTelegram'
import { SPRING } from '../motion/Press'
import { CountDial, Switch, LevelChips, SnapSlider, WheelSheetRow, Sheet, tick } from './controls'

export const MODES = ['meaning', 'reverse', 'reading', 'cloze']
export const COUNTS = [5, 10, 15, 20, 25, 30, 40, 50]      // the server takes 1–100
const TIMER_STOPS = TIMER_MODES.map(x => x.secs)           // calm → fast
const GLYPH = { meaning: 'quiz_meaning', reverse: 'quiz_reverse', reading: 'quiz_reading', cloze: 'quiz_cloze' }
const BASE = { mode: 'meaning', topic: null, missed: false, count: 10, retry: false, timeLimit: 20 }

export function loadLast() {
  try {
    const s = JSON.parse(localStorage.getItem('quizLast'))
    if (!s || !MODES.includes(s.mode)) return null
    if (!TIMER_MODES.some(x => x.secs === (s.timeLimit || 0))) s.timeLimit = 20      // an old timer (30 s): the slowest one now
    return s
  } catch { return null }
}

// ❤ 10 · next heart in 1 h 20 min. With no hearts left, says how to get one.
function HeartsPill({ h }) {
  const { t, num } = useT()
  const left = useCountdown(h.next_in ?? null)
  return (
    <div className="qm-hearts">
      <span className="qm-pill"><Art id="icon_heart" size={18} />{num(h.hearts)}</span>
      {h.hearts < h.max && <span className="qm-next">{t('nextHeartIn', fmtWait(left, t))}</span>}
      {h.hearts <= 0 && <p className="qm-warn">{t('heartsNeedOne')}</p>}
    </div>
  )
}

// "+8–48 🐾" on a Start button
function PawBadge({ count, secs }) {
  const { num, fa } = useT()
  const lo = quizPaw(PAW_FROM, count, secs || 0)?.points, hi = quizPaw(100, count, secs || 0)?.points
  if (!hi) return null
  return <span className="qm-paw">{fa ? `${num(lo)} تا ${num(hi)}` : `+${num(lo)}–${num(hi)}`} <Art id="icon_paw" size={16} /></span>
}

function Card({ tone, art, wide = false, title, sub, badge, disabled, onClick }) {
  return (
    <m.button className={`qm-card t-${tone} ${wide ? 'is-wide' : ''}`} disabled={disabled} whileTap={disabled ? undefined : { scale: 0.95 }} transition={SPRING}
      onClick={() => { tick(); onClick() }}>
      {badge != null && <em className="qm-badge">{badge}</em>}
      <span className="qm-art">{art}</span>
      <span className="qm-text"><b>{title}</b>
        <span className="qm-sub">{sub}</span></span>
    </m.button>
  )
}

export default function QuizSetup({ settings, onChange, onStart, loading, hearts }) {
  const { mode, level, topic, count, retry, timeLimit } = settings
  const open = useOpenLevels()
  const { t, num, fa, lang } = useT()
  const [topics, setTopics] = useState([])
  const [toFix, setToFix] = useState(null)
  const [points, setPoints] = useState(null)              // grammar points studied so far
  const [lockedTap, setLockedTap] = useState(null)        // the next locked level was tapped: say how to open it
  const [saved] = useState(loadLast)
  const [own, setOwn] = useState(() => !!visit.quizCustom)     // "Make my own" closes on every return
  const showOwn = on => { setOwn(on); setLockedTap(null); visit.quizCustom = on }
  // "Play again" only when that quiz can still be played (its level is open; "mixed" needs two)
  const last = saved && (saved.level ? open.includes(saved.level) : saved.missed || open.length > 1) ? saved : null

  useEffect(() => { api.quizProgress({ level: null, topic: null, mode: 'meaning' }).then(p => { setToFix(p.to_fix ?? 0); setPoints(p.grammar ?? 0) }).catch(() => {}) }, [])
  useEffect(() => {
    setTopics([])
    if (!level || !own) return
    api.topics(level).then(d => setTopics(d.topics)).catch(() => {})
  }, [level, own])

  const choose = patch => { setLockedTap(null); onChange({ ...settings, ...patch }) }
  const go = preset => { if (!loading) onStart({ ...BASE, level, ...preset }) }
  const sep = fa ? '، ' : ', '
  const short = s => [t(`modes.${s.mode}`)[0], s.missed ? t('qmFix') : levelLabel(s.level, t), num(s.count),
    s.timeLimit ? t('secs', num(s.timeLimit)) : '∞'].join(sep)
  const tm = timerMode(timeLimit || 0, lang)
  // levels: the open ones (+ "mixed" with two or more), and the next locked one as a hint
  const openLv = LEVELS.filter(l => l ? open.includes(l) : open.length > 1)
  const nextLocked = LEVELS.find(l => l && !open.includes(l))
  const lvLabel = (l, locked) => <>{locked && <Art id="icon_lock" size={16} />}{l ? l : t('levelDesc.all')}</>

  return (
    <div className="screen qmenu">
      {hearts && <HeartsPill h={hearts} />}

      {last && (
        <m.button className="qm-again" onClick={() => { tick(); onStart(last) }} disabled={loading} whileTap={{ scale: 0.97 }} transition={SPRING}>
          <Art id={GLYPH[last.mode]} size={48} className="qm-again-art" />
          <span className="qm-again-main"><b>{t('qmAgain')}</b><span>{short(last)}</span></span>
          <span className="qm-go">{t('qmGo')}</span>
        </m.button>
      )}

      <div className="qm-head">
        <h3 className="qs-title">{t('qmPick')}</h3>
        {openLv.length > 1 && <Switch options={openLv} value={level} onChange={l => choose({ level: l, topic: null })}
          label={l => l || t('levelDesc.all')} ariaLabel={t('qLevel')} />}
      </div>
      <div className="qm-grid">
        <Card tone="teal" art={<Art id="quiz_meaning" size={56} />} title={t('qmQuick')} sub={t('qmQuickSub', levelLabel(level, t))}
          disabled={loading} onClick={() => go({})} />
        <Card tone="coral" art={<Art id="notebook" size={56} />} title={t('qmFix')}
          sub={toFix === 0 ? t('qmFixNone') : t('qmFixSub')} badge={toFix ? num(toFix) : null}
          disabled={loading || toFix === 0} onClick={() => go({ missed: true, level: null, timeLimit: 0, count: Math.min(10, toFix) })} />
        <Card tone="sun" art={<Glyph id="mode_flash" size={56} />} title={t('qmSpeed')} sub={t('qmSpeedSub')}
          disabled={loading} onClick={() => go({ timeLimit: 10 })} />
        <Card tone="sky" art={<Art id="quiz_reading" size={56} />} title={t('qmReading')} sub={t('qmReadingSub')}
          disabled={loading} onClick={() => go({ mode: 'reading' })} />
        {/* only grammar already studied is asked; before the first lesson the card leads there */}
        <Card tone="mint" wide art={<Art id="quiz_cloze" size={56} />} title={t('qmGrammar')}
          sub={points ? t('qmGrammarSub', num(points)) : points === 0 ? t('qmGrammarFirst') : ''} disabled={loading || points === null}
          onClick={() => (points ? go({ mode: 'grammar', level: null, timeLimit: 0, count: Math.min(10, points) }) : navigate('grammar'))} />
      </div>

      <button className="qm-own" onClick={() => { tick(); showOwn(true) }}><Icon name="gear" size={18} />{t('qmOwn')}</button>

      <AnimatePresence>
        {own && (
          <Sheet key="own" title={t('qmOwn')} onClose={() => showOwn(false)} className="qm-sheet"
            footer={
              <button className="btn qm-start" onClick={() => onStart({ ...settings, missed: false })} disabled={loading}>
                <Icon name="quiz" />{loading ? t('starting') : t('startQuiz')}<PawBadge count={count} secs={timeLimit} />
              </button>}>
            <section>
              <h4 className="qm-lab">{t('type')}</h4>
              <div className="qm-types" role="radiogroup" aria-label={t('type')}>
                {MODES.map(md => (
                  <m.button key={md} role="radio" aria-checked={mode === md} className="qm-type" whileTap={{ scale: 0.93 }} transition={SPRING}
                    onClick={() => { if (mode !== md) { tick(); choose({ mode: md }) } }}>
                    <Art id={GLYPH[md]} size={40} />
                    <span>{t(`modes.${md}`)[0]}</span>
                  </m.button>
                ))}
              </div>
              <p className="qm-hint">{t(`modes.${mode}`)[1]}</p>
            </section>

            <section>
              <h4 className="qm-lab">{t('level')}</h4>
              <LevelChips levels={nextLocked ? [...openLv, nextLocked] : openLv} value={level} ariaLabel={t('level')}
                isLocked={l => !!l && !open.includes(l)} onLocked={l => setLockedTap(l)}
                onPick={l => choose({ level: l, topic: null })} label={lvLabel} />
              {lockedTap && <LevelPath compact level={lockedTap} />}
              {topics.length > 0 && (
                <WheelSheetRow title={t('topic')} done={t('done')}
                  values={[null, ...topics.map(tp => tp.topic_no)]} value={topic ?? null}
                  onChange={v => choose({ topic: v })}
                  label={v => { if (v == null) return t('anyTopic'); const tp = topics.find(x => x.topic_no === v); return tp ? (fa ? topicOf(tp, lang) : `${tp.topic_ja}（${tp.topic_en}）`) : '' }} />
              )}
            </section>

            <section>
              <h4 className="qm-lab">{t('questions')}</h4>
              <CountDial values={COUNTS.includes(count) ? COUNTS : [...COUNTS, count].sort((a, b) => a - b)} value={count}
                onChange={n => choose({ count: n })} label={num} ariaLabel={t('questions')} less={t('fewer')} more={t('more')} unit={t('qUnit')} />
            </section>

            <section>
              <h4 className="qm-lab">{t('timePerQ')}<span className="qm-lab-val">{tm.name.replace(/ Mode$|^حالت /, '')}</span></h4>
              <SnapSlider stops={TIMER_STOPS} value={timeLimit || 0} onChange={v => choose({ timeLimit: v })}
                ariaLabel={t('timePerQ')} valueText={`${tm.name}, ${tm.sub}`}
                thumb={v => <Glyph id={timerMode(v, lang).glyph} size={40} />}
                stopLabel={v => v ? t('secs', num(v)) : '∞'} />
            </section>

            <section>
              <h4 className="qm-lab">{t('whenWrong')}</h4>
              <Switch options={[false, true]} value={!!retry} onChange={v => choose({ retry: v })} ariaLabel={t('whenWrong')}
                label={v => v ? t('tryAgain') : t('showAnswer')} />
            </section>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  )
}
