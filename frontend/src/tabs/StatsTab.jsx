import { useState, useEffect } from 'react'
import { api } from '../api'
import { useT, meaningOf, inputDir, localDay } from '../i18n'
import Icon from '../Icon'
import BadgeShelf from '../badges/BadgeShelf'
import { useOpenLevels, useMe, LEVELS } from '../levels'
import { Art } from '../art'
import LevelPath from '../badges/LevelPath'
import { visit } from '../visit'
import Loading from '../Loading'
import { wordLink } from '../lookup'
import CatSprite from '../CatSprite'

const WEEKS = 18
const VIEWS = ['overview', 'badges', 'words']

// The road to the next level (Matin's chosen board, Dec 18): the alphabet, the level's words and
// kanji, each on its own bar with one clear rule, and grammar to come. The cat sits on the card.
function Road({ road }) {
  const { t, lang, ratio, pct: percent } = useT()
  if (!road) return null
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0)
  const rows = [
    { id: 'kana', glyph: 'あ', name: t('roadKana'), have: road.kana.done, of: road.kana.total, unit: t('roadLessons'), done: road.kana.finished },
    { id: 'words', glyph: '語', name: t('roadWords', road.level), have: road.words.known, of: road.words.total, unit: t('roadKnown') },
    { id: 'kanji', glyph: '漢', name: t('roadKanji', road.level), have: road.kanji.learned, of: road.kanji.total, unit: t('roadLearned') },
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
      <div className="road-row is-soon">
        <span className="road-glyph jp" lang="ja" aria-hidden="true">文</span>
        <span className="road-main"><b>{t('roadGrammar')}</b></span>
        <Icon name="lock" size={18} />
      </div>
      <p className="road-note">{t('roadNote')}</p>
    </section>
  )
}

// Your words: search any word, or the words you have met (newest first); each opens its word page
function WordFinder() {
  const { t, lang } = useT()
  const [q, setQ] = useState('')
  const [list, setList] = useState(null)
  useEffect(() => {
    let live = true
    const id = setTimeout(() => {
      api.words(q.trim() ? { search: q.trim(), limit: 30 } : { mine: true, limit: 30 })
        .then(d => { if (live) setList(d.words) }).catch(() => { if (live) setList([]) })
    }, q ? 250 : 0)
    return () => { live = false; clearTimeout(id) }
  }, [q])
  const label = { known: t('wsKnown'), learning: t('wsLearning'), new: t('wsNew') }
  return (
    <section className="finder">
      <label className="finder-box">
        <Icon name="search" size={18} />
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('wordSearch')} aria-label={t('wordSearch')} dir={inputDir(q)} />
      </label>
      {!q && <h2 className="group-title">{t('yourWords')}</h2>}
      {list == null ? <Loading className="empty" size={70} text={t('loading')} />
        : list.length === 0 ? <div className="empty-mini"><CatSprite name="search" size={84} /><span>{q ? t('noResults') : t('noWordsYet')}</span></div>
        : <ul className="finder-list">
          {list.map(w => (
            <li key={w.id} {...wordLink(w)}>
              <span className={`finder-dot is-${w.state}`} aria-hidden="true" />
              <span className="finder-w"><b className="jp" lang="ja">{w.kanji}</b>{w.reading && w.reading !== w.kanji && <span className="jp" lang="ja"> {w.reading}</span>}
                <small dir="auto">{meaningOf(w, lang)}</small></span>
              <span className={`finder-state is-${w.state}`}>{label[w.state]}</span>
            </li>
          ))}
        </ul>}
    </section>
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

export default function StatsTab({ onQuizMissed, onStartQuiz }) {
  const [s,   setS]   = useState(null)
  const [lb,  setLb]  = useState(null)
  const [bd,  setBd]  = useState(null)
  const [err, setErr] = useState(null)
  const open = useOpenLevels()
  const { me } = useMe()
  const { t, num, pct, lang, serverMsg } = useT()
  // Overview each time Progress opens, unless Home's paw chip asked for the badges
  const [view, setView] = useState(() => (VIEWS.includes(visit.statsView) ? visit.statsView : 'overview'))
  const show = v => { setView(v); window.scrollTo(0, 0); visit.statsView = v }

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
  if (!s)  return <Loading className="empty" text={t('loading')} />

  const exam = s.exam_days_left
  const openLevels = s.levels.filter(lv => open.includes(lv.level))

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
          <Road road={s.road} />
          {open.length < LEVELS.filter(Boolean).length && <>
            <h2 className="group-title">{t('medalsTitle')}</h2>
            <LevelPath variant="row" />
          </>}
          <div className="figures">
            <div className="figure f-sun"><Art id="icon_flame" size={26} /><b>{num(s.streak.current)}</b><span>{t('dayStreak')}</span></div>
            {/* best streak only says something once it differs from today's; until then, the words you know */}
            {s.streak.best > s.streak.current || me?.home?.known == null
              ? <div className="figure f-sakura"><Icon name="trophy" /><b>{num(s.streak.best)}</b><span>{t('bestStreak')}</span></div>
              : <div className="figure f-sakura"><Icon name="book" /><b>{num(me.home.known)}</b><span>{t('wordsKnownL')}</span></div>}
            <div className="figure f-sky"><Icon name="cards" /><b>{num(s.total_reviews)}</b><span>{t('answers')}</span></div>
            <div className="figure f-mint"><Icon name="target" /><b>{pct(s.accuracy)}</b><span>{t('correct')}</span></div>
          </div>
          {exam != null && exam >= 0 && (
            <p className="note">{exam === 0 ? t('examIsToday') : t('examIsIn', exam, localDay(s.exam_date, lang))}</p>
          )}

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
          {bd ? <BadgeShelf data={bd} onStartQuiz={onStartQuiz} /> : <Loading className="empty" size={90} text={t('loading')} />}
        </div>
      )}

      {view === 'words' && (
        <div className="pt-view">
          <WordFinder />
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
          <p className="note">{t('knownNote')}</p>

          <h2 className="group-title">{t('missMost')}</h2>
          {s.most_missed.length > 0 ? (
            <div className="group">
              {s.most_missed.map(w => (
                <div className="row" key={w.id} {...wordLink(w)}>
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
            <div className="empty-mini"><CatSprite name="lazy" size={84} /><span>{t('noMissedYet')}</span></div>
          )}

          <div style={{ marginTop: 32, textAlign: 'center' }}>
            <button className="btn-text btn-danger" onClick={doReset}>{t('resetBtn')}</button>
          </div>
        </div>
      )}
    </div>
  )
}
