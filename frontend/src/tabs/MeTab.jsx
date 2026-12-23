// Me: the last week, then the only three things to keep (streak, hearts, medals), the road to the next
// level, this week's ranking and the calendar. Settings opens from the gear; the medal shelf is a page of its own.
import { useState, useEffect, useLayoutEffect } from 'react'
import { api } from '../api'
import { useT, localDay } from '../i18n'
import Icon from '../Icon'
import BadgeShelf from '../badges/BadgeShelf'
import { useOpenLevels, useMe, LEVELS } from '../levels'
import { Art } from '../art'
import LevelPath from '../badges/LevelPath'
import { visit } from '../visit'
import Loading from '../Loading'
import LoadError from '../LoadError'
import { wordLink } from '../lookup'
import CatSprite from '../CatSprite'
import SoundToggle from '../SoundToggle'
import TabHead from '../TabHead'
import { useBack, askConfirm } from '../hooks/useTelegram'

const WEEKS = 18

// The road to the next level (Matin's chosen board, Dec 18): the alphabet until it is read, the level's words,
// kanji and grammar, each on its own bar with one clear rule. The cat sits on the card.
function Road({ road }) {
  const { t, lang, ratio, pct: percent } = useT()
  if (!road) return null
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0)
  const rows = [
    ...(road.kana.finished ? [] : [{ id: 'kana', glyph: 'あ', name: t('roadKana'), have: road.kana.done, of: road.kana.total, unit: t('roadLessons') }]),
    { id: 'words', glyph: '語', name: t('roadWords', road.level), have: road.words.known, of: road.words.total, unit: t('roadKnown') },
    { id: 'kanji', glyph: '漢', name: t('roadKanji', road.level), have: road.kanji.learned, of: road.kanji.total, unit: t('roadLearned') },
    { id: 'grammar', glyph: '文', name: t('roadGrammar', road.grammar.level), have: road.grammar.done, of: road.grammar.total, unit: t('roadLessons'), done: road.grammar.done === road.grammar.total },
  ]
  return (
    <section className="road">
      <CatSprite name="wave" size={64} once className="road-cat" />
      <header className="road-head">
        <b>{road.next ? t('roadTitle', road.next) : t('roadAll')}</b>
        {road.next && <span className="road-chip"><bdi>{road.level}</bdi> {lang === 'fa' ? '←' : '→'} <bdi>{road.next}</bdi></span>}
      </header>
      {rows.map(r => (
        <div key={r.id} className={`road-row is-${r.id} ${r.done ? 'is-done' : ''}`}>
          <span className="road-glyph jp" lang="ja" aria-hidden="true">{r.done ? <Icon name="check" size={18} stroke={3} /> : r.glyph}</span>
          <span className="road-main">
            <span className="road-line"><b>{r.name}</b>
              <small>{r.done ? t('roadDone') : `${ratio(r.have, r.of)} ${r.unit}`}</small></span>
            <span className="road-bar"><i style={{ width: `${r.done ? 100 : pct(r.have, r.of)}%` }} /></span>
          </span>
          <span className="road-pct">{percent(r.done ? 100 : pct(r.have, r.of))}</span>
        </div>
      ))}
      <p className="road-note">{t('roadNote')}</p>
    </section>
  )
}

// The last 7 days: days studied, new words, how much was right, and what was hardest (tap: its page)
function Week({ w }) {
  const { t, lang, num, pct } = useT()
  if (!w) return null
  return (
    <section className="today-card week">
      <header><div><b>{t('weekTitle')}</b><small>{t('weekSub')}</small></div><CatSprite name={w.days ? 'dance' : 'lazy'} size={60} once /></header>
      {w.days === 0 ? <p className="week-empty">{t('weekEmpty')}</p> : (
        <div className="week-nums">
          <div><b>{num(w.days)}</b><span>{t('weekDays', w.days)}</span></div>
          <div><b>{num(w.new_words)}</b><span>{t('weekNew', w.new_words)}</span></div>
          <div><b>{pct(w.pct)}</b><span>{t('weekRight')}</span></div>
        </div>
      )}
      {w.hard.length > 0 && <p className="week-hard">{t('weekHard')} {w.hard.map((h, i) => (
        <span key={h.id}>{i > 0 && (lang === 'fa' ? '، ' : ', ')}<bdi className="jp" lang="ja" {...wordLink(h)}>{h.kanji}</bdi></span>))}</p>}
    </section>
  )
}

// This week's ranking as a small card: the top three and you; "all" opens the rest. Counted in answers.
function WeekRank({ lb, onJoin, joining, tgName }) {
  const { t, num } = useT()
  const [all, setAll] = useState(false)
  if (!lb) return null
  const top = all ? lb.board : lb.board.slice(0, 3)
  const mine = lb.me?.public && !top.some(e => e.me) ? [lb.me] : []
  return (
    <>
      <h2 className="group-title">{t('weekRank')}</h2>
      <div className="group">
        {lb.board.length ? [...top, ...mine].map(e => (
          <div className={`row ${e.rank <= 3 ? 'is-podium' : ''}`} key={e.rank}>
            {e.rank <= 3 ? <Art id={`podium_${e.rank}`} size={44} className="podium-art" alt={num(e.rank)} />
              : <span className="rank">{num(e.rank)}</span>}
            <div className="row-main"><div className="row-title" style={{ fontWeight: e.me ? 600 : 400 }}><bdi>{e.name}</bdi>{e.me ? t('youMark') : ''}</div></div>
            <span className="row-value">{t('nAnswers', e.week)}</span>
          </div>
        )) : <div className="row"><div className="row-main row-sub">{t('nobody')}</div></div>}
        {lb.board.length > 3 && (
          <button className="row" aria-expanded={all} onClick={() => setAll(x => !x)}>
            <div className="row-main"><div className="row-title" style={{ color: 'var(--link)', fontWeight: 600 }}>{t(all ? 'rankLess' : 'rankAll')}</div></div></button>)}
      </div>
      {lb.me && !lb.me.public && (tgName
        ? <button className="btn-plain rank-join" disabled={joining} onClick={onJoin}>{t('joinRankAs', tgName)}</button>
        : <p className="note">{t('hiddenRank')}</p>)}
    </>
  )
}

// Study calendar: one square per day, last WEEKS weeks, Monday first (Saturday first in Persian)
function Calendar({ days, today, label }) {
  const { lang, num } = useT()
  const counts = Object.fromEntries(days.map(d => [d.day, d.reviews]))
  const end = new Date(today + 'T00:00:00')
  const first = new Date(end)
  first.setDate(end.getDate() - ((end.getDay() + (lang === 'fa' ? 1 : 6)) % 7) - (WEEKS - 1) * 7)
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
      col.push(<i key={key} title={n != null ? `${localDay(key, lang)}: ${num(n)}` : undefined} style={{ background: shade(n) }} />)
    }
    cols.push(<div key={c}>{col}</div>)
  }
  return <div className="cal" aria-label={label}>{cols}</div>
}

export default function MeTab({ onOpen, onStartQuiz }) {
  const [s,   setS]   = useState(null)
  const [lb,  setLb]  = useState(null)
  const [bd,  setBd]  = useState(null)
  const [err, setErr] = useState(null)
  const open = useOpenLevels()
  const { me, reload } = useMe()
  const { t, num, lang } = useT()
  const [medals, setMedals] = useState(() => visit.meView === 'medals')      // the medal shelf, a page of its own
  const show = on => { setMedals(on); visit.meView = on ? 'medals' : null }
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [medals])     // each page starts at its top
  useBack(() => show(false), medals)

  async function load() {
    setErr(null)
    try {
      const [a, b, c] = await Promise.all([api.stats(), api.leaderboard(), api.badges().catch(() => null)])
      setS(a); setLb(b); setBd(c)
    } catch (e) { setErr(e.message) }
  }
  useEffect(() => { load() }, [])

  const doReset = () => askConfirm(t('resetConfirm'), async () => { await api.reset(); load(); reload?.() })

  // one tap to join the weekly ranking under your Telegram first name (Settings can change it)
  const tgName = (window.Telegram?.WebApp?.initDataUnsafe?.user?.first_name || '').trim().slice(0, 24)
  const [joining, setJoining] = useState(false)
  async function joinRank() {
    setJoining(true)
    try { await api.saveSettings({ public_name: tgName }); setLb(await api.leaderboard()) } catch { /* stays hidden */ }
    setJoining(false)
  }

  if (err) return <LoadError message={err} say={m => t('statsFailed', m)} onRetry={load} />
  if (!s)  return <Loading className="empty" text={t('loading')} />
  if (medals) return (
    <div className="screen">{bd ? <BadgeShelf data={bd} onStartQuiz={onStartQuiz} /> : <Loading className="empty" size={90} text={t('loading')} />}</div>
  )

  const exam = s.exam_days_left
  const owned = bd ? Object.keys(bd.owned).length : 0
  const openLevels = s.levels.filter(lv => open.includes(lv.level))
  return (
    <div className="screen me-tab">
      <TabHead title={t('titles.me')}>
        <SoundToggle />
        <button className="icon-btn" onClick={() => onOpen('settings')} aria-label={t('titles.settings')}><Icon name="gear" /></button>
      </TabHead>
      <Week w={s.week} />
      <div className="trio">
        <div className="trio-card"><Art id="icon_flame" size={36} /><b>{num(s.streak.current)}</b><span>{t('dayStreak')}</span>
          {s.streak.best > s.streak.current && <small>{t('bestN', s.streak.best)}</small>}</div>
        <div className="trio-card"><Art id="icon_heart" size={36} /><b>{num(me?.hearts?.hearts ?? 0)}</b><span>{t('heartsL')}</span></div>
        <button className="trio-card" onClick={() => show(true)}><Icon name="trophy" size={36} /><b>{num(owned)}</b><span>{t('medalsL')}</span></button>
      </div>
      {exam != null && exam >= 0 && (
        <p className="note">{exam === 0 ? t('examIsToday') : t('examIsIn', exam, localDay(s.exam_date, lang))}</p>
      )}

      <Road road={s.road} />

      <h2 className="group-title">{t('medalsTitle')}</h2>
      {open.length < LEVELS.filter(Boolean).length && <LevelPath variant="row" />}
      <button className="btn-plain all-medals" onClick={() => show(true)}>{t('allMedals')}</button>

      <WeekRank lb={lb} onJoin={joinRank} joining={joining} tgName={tgName} />

      <h2 className="group-title">{t('lastWeeks', WEEKS)}</h2>
      <div className="group">
        <Calendar days={s.heatmap} today={s.today} label={t('lastWeeks', WEEKS)} />
        <p className="note" style={{ textAlign: 'center', margin: '0 0 12px' }}>{t('calNote')}</p>
      </div>

      {openLevels.length > 1 && <>
        <h2 className="group-title">{t('byLevel')}</h2>
        <div className="group">
          {openLevels.map(lv => (
            <div className="row" key={lv.level} style={{ display: 'block' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span className="lv" style={{ '--lv': `var(--${lv.level})`, fontSize: 14 }}>{lv.level}</span>
                <span className="row-sub">{t('knownOf', lv.known, lv.learning, lv.total)}</span>
              </div>
              <div className="bar">
                <span style={{ width: `${(lv.known / lv.total) * 100}%`, background: `var(--${lv.level})` }} />
                <span style={{ width: `${(lv.learning / lv.total) * 100}%`, background: `color-mix(in srgb, var(--${lv.level}) 35%, transparent)` }} />
              </div>
            </div>
          ))}
        </div>
      </>}

      {me?.features?.admin && <button className="btn-plain" style={{ marginTop: 26 }} onClick={() => onOpen('admin')}><Icon name="chart" size={20} />Dashboard</button>}
      <div style={{ marginTop: 32, textAlign: 'center' }}>
        <button className="btn-text btn-danger" onClick={doReset}>{t('resetBtn')}</button>
      </div>
    </div>
  )
}
