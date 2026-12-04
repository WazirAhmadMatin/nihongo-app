import { useState, useEffect } from 'react'
import { api } from '../api'
import { LEVELS, levelLabel, Seg } from '../levels'
import { useT } from '../i18n'
import Icon from '../Icon'

export const MODES = ['meaning', 'reverse', 'reading', 'cloze']

const GLYPH = { meaning: '意', reverse: '語', reading: 'よ', cloze: '□' }

function Check({ on }) {
  return <span aria-hidden className={`check-dot ${on ? 'on' : ''}`}>{on && <Icon name="check" size={15} stroke={3} />}</span>
}

export default function QuizSetup({ settings, onChange, onStart, loading }) {
  const { mode, level, topic, missed, count, retry, timeLimit } = settings
  const set = (k, v) => onChange({ ...settings, [k]: v })
  const [topics, setTopics] = useState([])
  const [prog,   setProg]   = useState(null)
  const { t, num, fa } = useT()

  useEffect(() => {
    setProg(null)
    api.quizProgress({ level, topic: missed ? null : topic, mode }).then(setProg).catch(() => {})
  }, [level, topic, mode, missed])

  useEffect(() => {
    setTopics([])
    if (!level) return
    api.topics(level).then(d => setTopics(d.topics)).catch(() => {})
  }, [level])

  return (
    <div className="screen">
      <h2 className="group-title">{t('type')}</h2>
      <div className="modes">
        {MODES.map(m => (
          <button key={m} className="mode" onClick={() => set('mode', m)} aria-pressed={mode === m}>
            <span className="glyph" aria-hidden>{GLYPH[m]}</span>
            <b>{t(`modes.${m}`)[0]}</b>
            <span>{t(`modes.${m}`)[1]}</span>
          </button>
        ))}
      </div>

      <h2 className="group-title">{t('level')}</h2>
      <Seg scroll options={LEVELS} value={level} label={l => levelLabel(l, t)}
        onChange={l => onChange({ ...settings, level: l, topic: null })} />

      <h2 className="group-title">{t('words')}</h2>
      <div className="group">
        <button className="row" onClick={() => set('missed', false)}>
          <div className="row-main"><div className="row-title">{t('allWords')}</div></div><Check on={!missed} />
        </button>
        <button className="row" onClick={() => set('missed', true)}>
          <div className="row-main">
            <div className="row-title">{t('onlyMissed')}</div>
          </div><Check on={missed} />
        </button>
        {topics.length > 0 && !missed && (
          <label className="row">
            <div className="row-main"><div className="row-title">{t('topic')}</div></div>
            <select value={topic ?? ''} onChange={e => set('topic', e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">{t('anyTopic')}</option>
              {topics.map(tp => <option key={tp.topic_no} value={tp.topic_no}>{fa ? tp.topic_ja : `${tp.topic_ja}（${tp.topic_en}）`}</option>)}
            </select>
          </label>
        )}
      </div>

      {prog && prog.total > 0 && (
        <p className="note">
          {missed
            ? t('toFix', prog.missed)
            : prog.seen >= prog.total ? t('metAll', prog.total) : t('metSome', prog.seen, prog.total)}
        </p>
      )}

      <h2 className="group-title">{t('questions')}</h2>
      <Seg options={[5, 10, 20]} value={count} onChange={n => set('count', n)} label={num} />

      <h2 className="group-title">{t('timePerQ')}</h2>
      <Seg options={[0, 30, 20, 10, 5]} value={timeLimit} onChange={s => set('timeLimit', s)}
        label={s => s ? t('secs', s) : t('noLimit')} />
      <p className="note">{t('timeoutNote')}</p>

      <h2 className="group-title">{t('whenWrong')}</h2>
      <div className="group">
        <button className="row" onClick={() => set('retry', false)}>
          <div className="row-main"><div className="row-title">{t('showAnswer')}</div></div><Check on={!retry} />
        </button>
        <button className="row" onClick={() => set('retry', true)}>
          <div className="row-main">
            <div className="row-title">{t('tryAgain')}</div>
            <div className="row-sub">{t('tryAgainSub')}</div>
          </div><Check on={retry} />
        </button>
      </div>

      <div style={{ marginTop: 24 }}>
        <button className="btn" onClick={onStart} disabled={loading}><Icon name="quiz" />{loading ? t('starting') : t('startQuiz')}</button>
      </div>
    </div>
  )
}
