import { useState, useEffect } from 'react'
import { api } from '../api'
import { useT, meaningOf } from '../i18n'
import Icon from '../Icon'
import BadgeShelf from '../badges/BadgeShelf'
import { useOpenLevels, useMe, LEVELS } from '../levels'
import { Art } from '../art'
import LevelPath from '../badges/LevelPath'

const WEEKS = 18
const VIEWS = ['overview', 'badges', 'words']
const VIEW_KEY = 'statsView'

// The level ladder at a glance: N5 → N1, done / now / locked
function Journey({ levels }) {
  const { t } = useT()
  const unlocked = levels?.unlocked || ['N5']
  const top = unlocked[unlocked.length - 1]
  return (
    <ol className="journey" aria-label={t('journey')}>
      {LEVELS.filter(Boolean).map(lv => {
        const state = !unlocked.includes(lv) ? 'locked' : lv === top ? 'now' : 'done'
        return (
          <li key={lv} className={`jn jn-${state}`} style={{ '--lv': `var(--${lv})` }}>
            <span className="jn-dot">{state === 'locked' ? <Art id="icon_lock" size={18} /> : state === 'done' ? <Icon name="check" size={16} stroke={3} /> : lv}</span>
            <span className="jn-name">{lv}</span>
          </li>
        )
      })}
    </ol>
  )
}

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
  const { me } = useMe()
  const { t, num, lang, serverMsg } = useT()
  const [view, setView] = useState(() => {
    try { const v = localStorage.getItem(VIEW_KEY); if (VIEWS.includes(v)) return v } catch { /* storage off */ }
    return 'overview'
  })
  const show = v => { setView(v); window.scrollTo(0, 0); try { localStorage.setItem(VIEW_KEY, v) } catch { /* storage off */ } }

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

  // one tap to join the weekly ranking under your Telegram first name (Settings can change it)
  const tgName = (window.Telegram?.WebApp?.initDataUnsafe?.user?.first_name || '').trim().slice(0, 24)
  const [joining, setJoining] = useState(false)
  async function joinRank() {
    setJoining(true)
    try { await api.saveSettings({ public_name: tgName }); setLb(await api.leaderboard()) } catch { /* stays hidden */ }
    setJoining(false)
  }

  if (err) return <div className="empty">{t('statsFailed', err)}</div>
  if (!s)  return <div className="empty">{t('loading')}</div>

  const exam = s.exam_days_left
  const pctSign = lang === 'fa' ? '٪' : '%'
  const openLevels = s.levels.filter(lv => open.includes(lv.level))
  const lockedLevels = s.levels.filter(lv => !open.includes(lv.level))

  const ranking = (
    <>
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
      {lb?.me && !lb.me.public && (tgName
        ? <button className="btn-plain rank-join" disabled={joining} onClick={joinRank}>{t('joinRankAs', tgName)}</button>
        : <p className="note">{t('hiddenRank')}</p>)}
    </>
  )

  return (
    <div className="screen stats-screen">
      <div className="pt-tabs" role="tablist" aria-label={t('titles.stats')}>
        {VIEWS.map(v => (
          <button key={v} role="tab" aria-selected={view === v} className="pt-tab" onClick={() => show(v)}>{t(`pv_${v}`)}</button>
        ))}
      </div>

      {view === 'overview' && (
        <div className="pt-view">
          <div className="figures">
            <div className="figure f-sun"><Art id="icon_flame" size={26} /><b>{num(s.streak.current)}</b><span>{t('dayStreak')}</span></div>
            {/* best streak only says something once it differs from today's; until then, the words you know */}
            {s.streak.best > s.streak.current || me?.home?.known == null
              ? <div className="figure f-sakura"><Icon name="trophy" /><b>{num(s.streak.best)}</b><span>{t('bestStreak')}</span></div>
              : <div className="figure f-sakura"><Icon name="book" /><b>{num(me.home.known)}</b><span>{t('wordsKnownL')}</span></div>}
            <div className="figure f-sky"><Icon name="cards" /><b>{num(s.total_reviews)}</b><span>{t('answers')}</span></div>
            <div className="figure f-mint"><Icon name="target" /><b>{num(s.accuracy)}{pctSign}</b><span>{t('correct')}</span></div>
          </div>
          {exam != null && exam >= 0 && (
            <p className="note">{exam === 0 ? t('examIsToday') : t('examIsIn', exam, s.exam_date)}</p>
          )}

          <h2 className="group-title">{t('journey')}</h2>
          <Journey levels={me?.levels} />
          {open.length < LEVELS.filter(Boolean).length && <LevelPath />}

          {ranking}

          <h2 className="group-title">{t('lastWeeks', WEEKS)}</h2>
          <div className="group">
            <Calendar days={s.heatmap} today={s.today} label={t('lastWeeks', WEEKS)} />
            <p className="note" style={{ textAlign: 'center', margin: '0 0 12px' }}>{t('calNote')}</p>
          </div>
        </div>
      )}

      {view === 'badges' && (
        <div className="pt-view">
          {bd ? <BadgeShelf data={bd} onStartQuiz={onStartQuiz} /> : <div className="empty">{t('loading')}</div>}
        </div>
      )}

      {view === 'words' && (
        <div className="pt-view">
          <h2 className="group-title">{t('byLevel')}</h2>
          <div className="group">
            {openLevels.map(lv => (
              <div className="row" key={lv.level} style={{ display: 'block' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span className="lv" style={{ '--lv': `var(--${lv.level})`, fontSize: 14 }}>{lv.level}</span>
                  <span className="row-sub">{t('knownOf', lv.mastered, lv.learning, lv.total)}</span>
                </div>
                <div className="bar" dir="ltr">
                  <span style={{ width: `${(lv.mastered / lv.total) * 100}%`, background: `var(--${lv.level})` }} />
                  <span style={{ width: `${(lv.learning / lv.total) * 100}%`, background: `color-mix(in srgb, var(--${lv.level}) 35%, transparent)` }} />
                </div>
              </div>
            ))}
            {lockedLevels.length > 0 && (
              <button className="row locked-levels" onClick={() => show('overview')}>
                <Art id="icon_lock" size={22} />
                <div className="row-main"><div className="row-sub" style={{ marginTop: 0 }}>{t('lockedLevelsRow', lockedLevels.map(l => l.level).join(' · '))}</div></div>
                <Icon name="chev" className="flip" />
              </button>
            )}
          </div>
          <p className="note">{t('knownNote')}</p>

          <h2 className="group-title">{t('missMost')}</h2>
          {s.most_missed.length > 0 ? (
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
          ) : (
            <div className="empty-mini"><Art id="done" size={80} /><span>{t('noMissedYet')}</span></div>
          )}

          <div style={{ marginTop: 32, textAlign: 'center' }}>
            <button className="btn-text btn-danger" onClick={doReset}>{t('resetBtn')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
