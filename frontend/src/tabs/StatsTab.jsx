import { useState, useEffect } from 'react'
import { api } from '../api'
import { useT, meaningOf } from '../i18n'
import Icon from '../Icon'
import BadgeShelf from '../badges/BadgeShelf'
import { useOpenLevels } from '../levels'
import { Art } from '../art'
import LevelPath from '../badges/LevelPath'

const WEEKS = 18

// Study calendar: one square per day, last WEEKS weeks, Monday first
function Calendar({ days, today, label }) {
  const counts = Object.fromEntries(days.map(d => [d.day, d.reviews]))
  const end = new Date(today + 'T00:00:00')
  const first = new Date(end)
  first.setDate(end.getDate() - ((end.getDay() + 6) % 7) - (WEEKS - 1) * 7)
  const shade = n => n == null ? 'transparent'
    : n === 0 ? undefined
    : `color-mix(in srgb, var(--ok) ${n < 10 ? 35 : n < 30 ? 60 : n < 60 ? 80 : 100}%, transparent)`
  const cols = []
  for (let c = 0; c < WEEKS; c++) {
    const col = []
    for (let r = 0; r < 7; r++) {
      const d = new Date(first); d.setDate(first.getDate() + c * 7 + r)
      const key = d.toLocaleDateString('en-CA')
      const n = d > end ? null : (counts[key] || 0)
      col.push(<i key={key} title={n != null ? `${key}: ${n}` : undefined} style={{ background: shade(n) }} />)
    }
    cols.push(<div key={c}>{col}</div>)
  }
  return <div className="cal" dir="ltr" aria-label={label}>{cols}</div>
}

export default function StatsTab({ onQuizMissed, onStartQuiz }) {
  const [s,   setS]   = useState(null)
  const [lb,  setLb]  = useState(null)
  const [bd,  setBd]  = useState(null)
  const [err, setErr] = useState(null)
  const open = useOpenLevels()
  const { t, num, lang, serverMsg } = useT()

  async function load() {
    try {
      const [a, b, c] = await Promise.all([api.stats(), api.leaderboard(), api.badges().catch(() => null)])
      setS(a); setLb(b); setBd(c)
    } catch (e) { setErr(serverMsg(e.message)) }
  }
  useEffect(() => { load() }, [])

  async function doReset() {
    if (!confirm(t('resetConfirm'))) return
    await api.reset()
    load()
  }

  if (err) return <div className="empty">{t('statsFailed', err)}</div>
  if (!s)  return <div className="empty">{t('loading')}</div>

  const exam = s.exam_days_left
  return (
    <div className="screen">
      <div className="figures" style={{ marginTop: 8 }}>
        <div className="figure f-sun"><Art id="icon_flame" size={26} /><b>{num(s.streak.current)}</b><span>{t('dayStreak')}</span></div>
        <div className="figure f-sakura"><Icon name="trophy" /><b>{num(s.streak.best)}</b><span>{t('bestStreak')}</span></div>
        <div className="figure f-sky"><Icon name="cards" /><b>{num(s.total_reviews)}</b><span>{t('answers')}</span></div>
        <div className="figure f-mint"><Icon name="target" /><b>{num(s.accuracy)}{lang === 'fa' ? '٪' : '%'}</b><span>{t('correct')}</span></div>
      </div>
      {exam != null && exam >= 0 && (
        <p className="note">{exam === 0 ? t('examIsToday') : t('examIsIn', exam, s.exam_date)}</p>
      )}

      {bd && <BadgeShelf data={bd} onStartQuiz={onStartQuiz} />}

      <h2 className="group-title">{t('lastWeeks', WEEKS)}</h2>
      <div className="group">
        <Calendar days={s.heatmap} today={s.today} label={t('lastWeeks', WEEKS)} />
        <p className="note" style={{ textAlign: 'center', margin: '0 0 12px' }}>{t('calNote')}</p>
      </div>

      <h2 className="group-title">{t('byLevel')}</h2>
      {open.length < s.levels.length && <LevelPath />}
      <div className="group" style={{ marginTop: open.length < s.levels.length ? 12 : undefined }}>
        {s.levels.map(lv => (
          <div className="row" key={lv.level} style={{ display: 'block', opacity: open.includes(lv.level) ? 1 : .5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="lv" style={{ '--lv': `var(--${lv.level})`, fontSize: 14 }}>{open.includes(lv.level) ? lv.level : `🔒 ${lv.level}`}</span>
              <span className="row-sub">{t('knownOf', lv.mastered, lv.learning, lv.total)}</span>
            </div>
            <div className="bar" dir="ltr">
              <span style={{ width: `${(lv.mastered / lv.total) * 100}%`, background: `var(--${lv.level})` }} />
              <span style={{ width: `${(lv.learning / lv.total) * 100}%`, background: `color-mix(in srgb, var(--${lv.level}) 35%, transparent)` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="note">{t('knownNote')}</p>

      {s.most_missed.length > 0 && (
        <>
          <h2 className="group-title">{t('missMost')}</h2>
          <div className="group">
            {s.most_missed.map(w => (
              <div className="row" key={w.id}>
                <bdi className="jp" style={{ fontSize: 20, fontWeight: 600, minWidth: 64 }}>{w.kanji}</bdi>
                <div className="row-main">
                  <div className="row-sub" style={{ marginTop: 0 }}>{w.reading && <bdi className="jp">{w.reading}</bdi>}{w.reading ? ': ' : ''}{meaningOf(w, lang)}</div>
                </div>
                <span className="row-value">{num(w.count)}×</span>
              </div>
            ))}
            <button className="row" onClick={onQuizMissed}>
              <div className="row-main"><div className="row-title" style={{ color: 'var(--link)', fontWeight: 600 }}>{t('quizMe')}</div></div>
              <Icon name="quiz" style={{ color: 'var(--link)' }} />
            </button>
          </div>
        </>
      )}

      <h2 className="group-title">{t('thisWeek')}</h2>
      <div className="group">
        {lb?.board.length ? lb.board.map(e => (
          <div className={`row ${e.rank <= 3 ? 'is-podium' : ''}`} key={e.rank}>
            {e.rank <= 3 ? <Art id={`podium_${e.rank}`} size={44} className="podium-art" alt={num(e.rank)} />
              : <span className="rank">{num(e.rank)}</span>}
            <div className="row-main"><div className="row-title" style={{ fontWeight: e.me ? 600 : 400 }}><bdi>{e.name}</bdi>{e.me ? t('youMark') : ''}</div></div>
            <span className="row-value">{t('nAnswers', e.week)}</span>
          </div>
        )) : <div className="row"><div className="row-main row-sub">{t('nobody')}</div></div>}
      </div>
      {lb?.me && !lb.me.public && <p className="note">{t('hiddenRank')}</p>}

      <div style={{ marginTop: 32, textAlign: 'center' }}>
        <button className="btn-text btn-danger" onClick={doReset}>{t('resetBtn')}</button>
      </div>
    </div>
  )
}
