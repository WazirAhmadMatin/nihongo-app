// Kanji: lessons of 5 kanji (strokes, on'yomi, kun'yomi, words), spaced reviews toward mastery,
// a kanji page for every kanji, and kanji quizzes by section (incl. JLPT-style questions).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFocus, useLeaveGuard, useBack, confirmLeave, navigate } from '../hooks/useTelegram'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { useT } from '../i18n'
import { Art } from '../art'
import Icon from '../Icon'
import { Sheet, tick } from '../quiz/controls'
import { m, AnimatePresence } from 'motion/react'
import { SPRING } from '../motion/Press'
import SkyChart from '../kanji/SkyChart'
import TownMap from '../kanji/TownMap'
import WordVoice from '../WordVoice'
import { stopAllSounds } from '../sounds'
import { HeartRow } from '../quiz/Hearts'
import { Confetti } from '../quiz/Reveal'
import { StrokeAnimator, TracePad } from '../kanji/Strokes'
import Question, { Mark } from '../kanji/Question'
import { KS } from '../kanji/strings'
import '../kanji/kanji.css'
import { visit } from '../visit'
import { wordLink } from '../lookup'
import Loading from '../Loading'
import CatSprite from '../CatSprite'

// Opened from Home's daily path, "back" leads to Today (the next stop), not the Kanji front page
const useS = () => {
  const { lang } = useT()
  const s = KS[lang] || KS.en
  return [visit.kanjiStart ? { ...s, backHome: s.backToday } : s, lang]
}
const meaningOf = (w, lang) => (lang === 'fa' && w?.persian) || w?.english || ''
const kw = (d, lang) => (lang === 'fa' ? d?.fa : d?.kw) || ''
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1', 'Other']

// Readings have no recorded clips: the phone's own Japanese voice reads them, where it has one
function speak(text) {
  try {
    const u = new SpeechSynthesisUtterance(text.replace(/[.\-－]/g, ''))
    u.lang = 'ja-JP'; u.rate = 0.85
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(u)
  } catch { /* no speech on this phone */ }
}
const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
function Say({ text, label }) {
  if (!canSpeak) return null
  return <button type="button" className="word-voice" aria-label={label} onClick={e => { e.stopPropagation(); speak(text) }}>
    <Icon name="sound" size={18} /></button>
}

// the same kun'yomi as a prefix or suffix (-い.る) shows once
const uniqKun = list => [...new Map((list || []).map(r => [r.replace(/^-|-$/g, ''), r])).values()]

// kun'yomi as KANJIDIC writes it: やす.む → stem やす + okurigana む (greyed)
function Kun({ r }) {
  const [stem, oku] = r.replace(/^-|-$/g, '').split('.')
  return <span className="jp" lang="ja">{stem}{oku && <span className="k-oku">{oku}</span>}</span>
}

export default function KanjiTab() {
  const [s] = useS()
  // Opened from elsewhere: "Practice this kanji" on a kanji page over a word page, or the kanji stop of
  // Home's daily path (the reviews or the lesson; finishing it goes back to Home, the next stop)
  const fromPath = useRef(visit.kanjiStart)
  const [view, setView] = useState(() => visit.kanjiPractice
    ? { name: 'quiz', section: 'mixed', scope: `k:${visit.kanjiPractice}`, count: 8 }
    : visit.kanjiStart === 'review' || visit.kanjiStart === 'lesson' ? { name: visit.kanjiStart } : { name: 'home' })
  const [pages, setPages] = useState([])              // the kanji page over any view; a part or look-alike opened from it stacks
  const page = pages[pages.length - 1] || null
  const setPage = ch => setPages(ch ? [ch] : [])
  const [o, setO] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => api.kanji().then(d => { setO(d); setErr(null) }).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  useEffect(() => stopAllSounds, [view.name, page])   // a slow clip never plays on the next view
  const home = () => {
    if (fromPath.current) { fromPath.current = null; navigate(null); return }
    setView({ name: 'home' }); load(); window.scrollTo(0, 0)
  }
  // Back: closes the kanji page first, then leaves a lesson, review, quiz or cards for the
  // section's front page (asking first while one is unfinished)
  useBack(() => (page ? setPages(p => p.slice(0, -1)) : confirmLeave(home)), !!page || view.name !== 'home')

  let body
  if (err) body = <div className="empty"><CatSprite name="cable" size={120} />{err}</div>
  else if (!o) body = <Loading className="loading jp" text={s.loading} />
  else if (view.name === 'lesson') body = <Lesson onDone={home} onOpen={setPage} />
  else if (view.name === 'review') body = <Review onDone={home} onOpen={setPage} />
  else if (view.name === 'quiz') body = <QuizRun key={view.round || 0} {...view} onDone={home} onOpen={setPage}
    onAgain={() => setView(v => ({ ...v, round: (v.round || 0) + 1 }))} />
  else if (view.name === 'cards') body = <Flashcards key={view.round || 0} scope={view.scope} onDone={home} onOpen={setPage}
    onAgain={() => setView(v => ({ ...v, round: (v.round || 0) + 1 }))} />
  else body = <Home o={o} setO={setO} go={v => { setView(v); window.scrollTo(0, 0) }} onOpen={setPage} />

  return (
    <div className="screen kanji-screen">
      {body}
      {/* Opened from a lesson, review, quiz or cards, the page only goes back to it: a button that
          starts something else would leave the lesson half done. */}
      {page && <KanjiPage ch={page} onClose={() => setPage(null)} onOpen={ch => setPages(p => [...p, ch])}
        prev={pages[pages.length - 2]} onBack={() => setPages(p => p.slice(0, -1))}
        backTo={view.name === 'home' ? null : view.name}
        onPractice={ch => { setPage(null); setView({ name: 'quiz', section: 'mixed', scope: `k:${ch}`, count: 8 }) }} />}
    </div>
  )
}

// ── Home of the section ─────────────────────────────────────────────────────────
function Home({ o, setO, go, onOpen }) {
  const [s, lang] = useS()
  const { num, ratio, pct: percent } = useT()
  const [scope, setScope] = useState(o.learned ? 'learned' : 'N5')
  const picked = useRef(false)
  useEffect(() => { if (o.learned && !picked.current) setScope('learned') }, [o.learned])
  const [q, setQ] = useState('')
  const [miss, setMiss] = useState(false)
  const [pane, setPane] = useState(() => (PANES.includes(visit.kanjiPane) ? visit.kanjiPane : 'learn'))
  const pickPane = p => { setPane(p); visit.kanjiPane = p }
  const [mapMode, setMapMode] = useState('town')
  const plan = o.plan
  const goal = plan || 700
  const [goals, setGoals] = useState(false)       // the goal list stays folded: start first, choose later

  if (!plan) return (
    <div className="k-home">
      <h1 className="it-title jp" lang="ja">漢字</h1>
      <ol className="k-how">
        {s.how.map(([g, t, sub], j) => (
          <li key={t} style={{ '--d': `${j * 90}ms` }}>
            <span className="k-how-ic jp" lang="ja" aria-hidden="true">{g}</span>
            <span><b>{t}</b><small>{sub}</small></span>
          </li>
        ))}
      </ol>
      {/* a beginner starts at once on the steady plan; the goal can change any time (600 / 700 switch) */}
      <button className="btn k-first" onClick={() => api.kanjiPlan(600).then(r => { setO(r); go({ name: 'lesson' }) })}>
        {s.startFirst} <span className="jp" lang="ja">日 月 木 山 川</span>
      </button>
      <p className="k-note">{s.startFirstNote}</p>
      {!goals && <button className="btn-text" onClick={() => setGoals(true)}>{s.pickPlanNow}</button>}
      {goals && <>
      <h2 className="group-title">{s.pickPlan}</h2>
      <div className="k-plans">
        {[600, 700].map(p => (
          <button key={p} className="step k-plan" onClick={() => api.kanjiPlan(p).then(setO)}>
            <span className="step-dot k-plan-dot">{num(p)}</span>
            <span className="step-text"><b>{s[`plan${p}`]}</b><span>{s[`plan${p}Sub`]}</span></span>
            <Icon name="chev" size={18} className="step-chev" />
          </button>
        ))}
      </div>
      <p className="k-note">{s.masteredHow}</p>
      </>}
    </div>
  )

  // the map's search and views: above the map, or in the town's top bar (the town fills the screen)
  const mapTools = <>
      <form className="k-search" onSubmit={e => { e.preventDefault(); const c = find(o, q); setMiss(!c); if (c) onOpen(c) }}>
        <Icon name="search" size={18} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={s.search} enterKeyHint="search" />
      </form>
      {miss && <p className="k-note">{s.notFound}</p>}
      <div className="k-mapmode seg" role="tablist">
        {['town', 'sky', 'journey', 'levels'].map(m => <button key={m} role="tab" aria-pressed={mapMode === m} aria-selected={mapMode === m}
          onClick={() => { setMapMode(m); window.scrollTo(0, 0) }}>{s.mapModes[m]}</button>)}
      </div>
    </>

  const pct = Math.min(100, Math.round(100 * o.mastered / goal))
  const blocked = o.lesson_blocked
  return (
    <div className="k-home">
      <div className="seg k-panes" role="tablist">
        {PANES.map(p => <button key={p} role="tab" aria-pressed={pane === p} aria-selected={pane === p} onClick={() => pickPane(p)}>{s.panes[p]}</button>)}
      </div>

      <div key={pane} className="k-pane">
      {pane === 'learn' && <>
      <section className="k-hero">
        <div className="k-hero-glyph jp" lang="ja" aria-hidden="true">漢</div>
        <div className="k-hero-main">
          <Ring pct={pct} label={percent(pct)} />
          <div className="k-hero-text">
            <p className="k-hero-eyebrow">{s.goalLabel(num(goal))}</p>
            <h1 className="k-hero-big">{num(o.mastered)}<small>{lang === 'fa' ? ' از ' : ' / '}{num(goal)}</small></h1>
            <p className="k-hero-sub">{s.masteredWord}</p>
          </div>
        </div>
        <div className="k-hero-stats">
          <span><b>{num(o.learned)}</b>{s.learnedWord}</span>
          <span><b>{num(o.locked)}</b>{s.lockedWord}</span>
          {o.pace && <span><b>{num(o.pace.day)}</b>{s.dayWord}</span>}
        </div>
        {o.pace && <p className="k-pace">{s.ahead(o.pace.ahead_days)}</p>}
        <div className="k-plan-switch" role="radiogroup" aria-label={s.pickPlan}>
          {[600, 700].map(p => <button key={p} role="radio" aria-checked={plan === p} className={plan === p ? 'is-on' : ''}
            onClick={() => api.kanjiPlan(p).then(setO)}>{num(p)}</button>)}
        </div>
      </section>

      <UpNext o={o} go={go} onPractice={() => pickPane('play')} />
      {o.week && <WeekStrip week={o.week} />}

      {o.milestone && (
        <button className="step k-milestone" onClick={() => go({ name: 'quiz', section: 'mixed', scope: `m${o.milestone}`, count: 20 })}>
          <span className="step-dot"><Icon name="trophy" size={18} /></span>
          <span className="step-text"><b>{s.milestone(num(o.milestone))}</b><span>{s.milestoneSub}</span></span>
          <span className="step-go">{s.start}</span>
        </button>
      )}

      <h2 className="group-title">{s.levels}</h2>
      <ul className="k-levels">
        {o.levels.filter(l => l.level !== 'Other').map(l => (
          <li key={l.level} className="k-level" style={{ '--lv': `var(--${l.level})` }}>
            <span className="lv">{l.level}</span>
            <span className="k-level-bar"><i style={{ width: `${100 * l.learned / l.total}%` }} /><i className="m" style={{ width: `${100 * l.mastered / l.total}%` }} /></span>
            <span className="k-level-n">{ratio(l.mastered, l.total)}</span>
            <button className="k-test" onClick={() => go({ name: 'quiz', section: 'mixed', scope: l.level, count: 20 })}>
              {l.test != null ? s.best(num(l.test)) : s.testTake}
            </button>
          </li>
        ))}
      </ul>
      </>}

      {pane === 'play' && <PlayPane o={o} s={s} scope={scope} setScope={v => { picked.current = true; setScope(v) }} go={go} />}

      {pane === 'map' && (mapMode === 'town'
        ? <TownMap o={o} s={s} onOpen={onOpen} go={go} onPractice={() => pickPane('play')} onAll={() => setMapMode('journey')} tools={mapTools} />
        : <>
          {mapTools}
          {mapMode === 'sky' && o.units ? <SkyChart o={o} s={s} onOpen={onOpen} /> : mapMode === 'journey' && o.units ? <Journey o={o} onOpen={onOpen} onLevels={() => setMapMode('levels')} /> : <KanjiMap o={o} onOpen={onOpen} />}
        </>)}
      {pane === 'map' && mapMode !== 'town' && <p className="k-note">{s.draft}<br />{s.credit}</p>}
      </div>
    </div>
  )
}

const PANES = ['learn', 'play', 'map']

// Play: practice and quizzes as one game menu (like the word quiz). Which kanji on top, four
// one-tap cards, the JLPT mock test, and every other drill in a sheet.
const PLAY_MORE = [
  ...['look', 'build', 'match', 'write'].map(p => ({ id: p, practice: true })),
  ...['onyomi', 'kunyomi', 'words', 'meaning', 'strokes'].map(sec => ({ id: sec, practice: false })),
]
function PlayPane({ o, s, scope, setScope, go }) {
  const { num } = useT()
  const [more, setMore] = useState(false)
  const none = scope === 'learned' && !o.learned               // "My kanji" before the first lesson
  const card = (tone, glyph, [title, sub], to, off = none) => (
    <m.button key={title} className={`qm-card t-${tone} k-play-card`} disabled={off} whileTap={off ? undefined : { scale: 0.95 }} transition={SPRING}
      onClick={() => { tick(); go(to) }}>
      <span className="k-play-ic jp" lang="ja" aria-hidden="true">{glyph}</span>
      <b>{title}</b><span className="qm-sub">{sub}</span>
    </m.button>
  )
  const drill = d => d.practice
    ? { name: 'quiz', section: d.id, scope, count: d.id === 'match' ? 12 : 10 }
    : { name: 'quiz', section: d.id, scope, count: 10 }
  return (
    <>
      <div className="k-scope" role="radiogroup" aria-label={s.chooseKanji}>
        <button className={`chip ${scope === 'learned' ? 'is-on' : ''}`} onClick={() => setScope('learned')}>{s.myKanji}</button>
        {LEVELS.slice(0, 5).map(lv => <button key={lv} className={`chip ${scope === lv ? 'is-on' : ''}`} onClick={() => setScope(lv)}>{lv}</button>)}
      </div>
      {none && <p className="k-empty-note"><span className="jp" lang="ja" aria-hidden="true">空</span>{s.emptyLearned}</p>}
      <div className="qm-grid">
        {card('teal', '札', s.prac.flash, { name: 'cards', scope })}
        {card('coral', '混', s.quickQuiz, { name: 'quiz', section: 'mixed', scope, count: 10 })}
        {card('sun', '速', s.prac.speed, { name: 'quiz', section: 'speed', scope, count: 40, speed: true })}
        {card('sky', '弱', s.prac.weak, { name: 'quiz', section: 'mixed', scope: 'weak', count: 10, practice: true }, !o.learned)}
      </div>
      <button className="step k-mock-row" disabled={none} onClick={() => go({ name: 'quiz', section: 'jlpt', scope, count: 20, timed: true })}>
        <span className="step-dot k-play-dot jp" lang="ja" aria-hidden="true">試</span>
        <span className="step-text"><b>{s.mockTest[0]}</b><span>{s.mockTest[1]}</span></span>
        <Icon name="chev" size={18} className="step-chev" />
      </button>
      <button className="qm-own" disabled={none} onClick={() => { tick(); setMore(true) }}>{s.moreDrills(num(PLAY_MORE.length))}</button>
      <AnimatePresence>
        {more && <Sheet key="more" title={s.moreDrills(num(PLAY_MORE.length))} onClose={() => setMore(false)}>
          {[true, false].map(pr => (
            <section key={String(pr)}>
              <p className="qm-lab">{pr ? s.drillsPractice : s.drillsQuiz}</p>
              <div className="k-drills">
                {PLAY_MORE.filter(d => d.practice === pr).map(d => {
                  const [title, sub] = pr ? s.prac[d.id] : [s.sections[d.id], s.sectionSub[d.id]]
                  return (
                    <button key={d.id} className="k-section" onClick={() => { setMore(false); go(drill(d)) }}>
                      <b>{title}</b><span>{sub}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </Sheet>}
      </AnimatePresence>
    </>
  )
}

// The last 7 days, one bubble each: did you learn or review kanji that day?
function WeekStrip({ week }) {
  const [s, lang] = useS()
  const { num } = useT()
  const fmt = new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR' : 'en', { weekday: 'narrow' })
  const max = Math.max(1, ...week.days.map(d => d.learned + d.reviewed))
  return (
    <section className="k-week" aria-label={s.weekTitle}>
      <div className="k-week-head">
        <b>{s.weekTitle}</b>
        <span>{s.weekSum(num(week.learned), num(week.reviewed))}</span>
      </div>
      <ol className="k-week-days">
        {week.days.map((d, j) => {
          const n = d.learned + d.reviewed
          return (
            <li key={d.day} className={`${n ? 'on' : ''} ${j === 6 ? 'today' : ''}`} title={`${d.day}: ${n}`}>
              <i style={{ '--h': `${n ? 30 + 70 * n / max : 12}%` }} />
              <small>{fmt.format(new Date(d.day + 'T12:00:00'))}</small>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// The kanji map as a journey: the book units one after another, then the rest by level.
const STATE_CLS = ['', 'st1', 'st2', 'st3']
function Journey({ o, onOpen, onLevels }) {
  const [s] = useS()
  const { num } = useT()
  const chars = useMemo(() => [...o.order], [o.order])
  const here = useRef(null)
  const unitEnd = o.units.length ? o.units[o.units.length - 1][1] + o.units[o.units.length - 1][2] : 0
  const nodes = useMemo(() => {
    const list = o.units.map(([u, start, n]) => ({ key: `u${u}`, title: s.unit(num(u)), idx: [...Array(n).keys()].map(k => start + k) }))
    const lv = [...o.lv]
    for (const [code, name] of [['5', 'N5'], ['4', 'N4'], ['3', 'N3'], ['2', 'N2'], ['1', 'N1'], ['0', 'Other']]) {
      const idx = []
      for (let k = unitEnd; k < chars.length; k++) if (lv[k] === code) idx.push(k)
      if (idx.length) list.push({ key: name, title: s.beyond(name), idx, level: name })
    }
    return list
  }, [o, chars, unitEnd, s, num])
  const firstOpen = nodes.findIndex(n => n.idx.some(k => o.states[k] === '0'))
  useEffect(() => { here.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }) }, [])
  return (
    <ol className="k-journey">
      {nodes.map((n, j) => {
        const learned = n.idx.filter(k => o.states[k] !== '0').length
        const mastered = n.idx.filter(k => o.states[k] >= '2').length
        const state = learned === n.idx.length ? 'done' : j === firstOpen ? 'here' : j < firstOpen ? 'part' : 'ahead'
        const shown = n.idx.slice(0, 30)
        return (
          <li key={n.key} ref={j === firstOpen ? here : null} className={`k-jnode is-${state}`}
            style={{ '--p': `${(100 * learned) / n.idx.length}%` }}>
            <span className="k-jdot" aria-hidden="true">{state === 'done' ? '✓' : n.level ? (n.level === 'Other' ? '+' : n.level) : num(j + 1)}</span>
            <div className="k-jbody">
              <div className="k-jhead">
                <b>{n.title}</b>
                {state === 'here' && <span className="k-jhere">{s.youAreHere}</span>}
                <small>{s.jcount(num(learned), num(n.idx.length))}{mastered ? ` · ${s.jmastered(num(mastered))}` : ''}</small>
              </div>
              <div className="k-jchars" lang="ja">
                {shown.map(k => <button key={k} className={`k-jc ${STATE_CLS[+o.states[k]]}`} onClick={() => onOpen(chars[k])}>{chars[k]}</button>)}
                {n.idx.length > shown.length && <button className="k-jmore" onClick={onLevels}>+{num(n.idx.length - shown.length)}</button>}
              </div>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

// The one thing to do next: reviews first, then a new lesson, then optional practice.
function UpNext({ o, go, onPractice }) {
  const [s] = useS()
  const { num } = useT()
  const blocked = o.lesson_blocked
  let card
  if (o.due) card = {
    tone: 'review', eyebrow: s.upNext, title: s.nextReview(num(o.due)), sub: s.nextReviewSub(num(Math.max(1, Math.ceil(o.due * 0.4)))),
    glyph: '復', cta: s.startReview, act: () => go({ name: 'review' }),
  }
  else if (!blocked && o.next.length) card = {
    tone: o.lessons_today ? 'bonus' : 'lesson', eyebrow: o.lessons_today ? s.bonusEyebrow : s.upNext,
    title: o.lessons_today ? s.bonusLesson : s.nextLesson, sub: o.next[0]?.unit ? `${s.unit(num(o.next[0].unit))} · ${s.aboutMin(num(5))}` : s.aboutMin(num(5)),
    kanji: o.next.map(x => x.kanji), cta: s.startLesson, act: () => go({ name: 'lesson' }),
  }
  else card = {
    tone: 'done', eyebrow: s.doneToday, title: s.doneTitle, sub: o.learned ? s.doneSub : s.lessonDoneToday,
    glyph: '済', cta: o.learned ? s.practiceAnyway : null, act: onPractice,
  }
  return (
    <section className={`k-next k-next-${card.tone}`}>
      <p className="k-next-eyebrow">{card.eyebrow}</p>
      <div className="k-next-row">
        <div className="k-next-text">
          <h2>{card.title}</h2>
          <p>{card.sub}</p>
        </div>
        {card.glyph && <span className="k-next-glyph jp" lang="ja" aria-hidden="true">{card.glyph}</span>}
      </div>
      {card.kanji && <div className="k-next-kanji" lang="ja">{card.kanji.map((c, j) => <span key={c} className="k-serif" style={{ '--d': `${j * 60}ms` }}>{c}</span>)}</div>}
      {card.cta && <button className="btn k-next-go" onClick={() => { haptic('light'); card.act() }}>{card.cta}</button>}
      <div className="k-next-status">
        <span className={o.due ? '' : 'ok'}>{o.due ? '○' : '✓'} {s.reviews}</span>
        <span className={o.lessons_today ? 'ok' : ''}>{o.lessons_today ? '✓' : '○'} {s.lesson}</span>
      </div>
    </section>
  )
}

// progress as a ring: the share of the goal mastered
function Ring({ pct, label }) {
  const r = 34, c = 2 * Math.PI * r
  return (
    <div className="k-ring" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
        <circle cx="40" cy="40" r={r} className="k-ring-bg" />
        <circle cx="40" cy="40" r={r} className="k-ring-fg" strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(pct, pct > 0 ? 2 : 0) / 100)} />
      </svg>
      <span>{label}</span>
    </div>
  )
}

// a typed kanji, or the first kanji in it
function find(o, q) {
  const t = (q || '').trim()
  return [...t].find(c => o.order.includes(c)) || null
}

function KanjiMap({ o, onOpen }) {
  const [s] = useS()
  const { num } = useT()
  // open the first level that still has new kanji
  const [open, setOpen] = useState(() => (o.levels.find(l => l.learned < l.total) || o.levels[0]).level)
  return (
    <div className="k-map">
      {o.levels.map(l => (
        <details key={l.level} open={open === l.level} onToggle={e => e.currentTarget.open && setOpen(l.level)}>
          <summary><span className="lv" style={{ '--lv': `var(--${l.level === 'Other' ? 'MY' : l.level})` }}>{l.level}</span> {num(l.learned)}/{num(l.total)}</summary>
          {open === l.level && <MapGrid o={o} level={l.level} onOpen={onOpen} />}
        </details>
      ))}
      <p className="k-legend">{['new', 'learning', 'mastered', 'locked'].map((k, i) => <span key={k}><i className={`st${i}`} />{s.states[k]}</span>)}</p>
    </div>
  )
}

function MapGrid({ o, level, onOpen }) {
  const code = level === 'Other' ? '0' : level.slice(1)
  const cells = useMemo(() => {
    const chars = [...o.order], lv = [...o.lv]
    return chars.map((c, k) => [c, o.states[k], lv[k]]).filter(x => x[2] === code)
  }, [o, code])
  return (
    <div className="k-grid-cells" lang="ja">
      {cells.map(([c, st]) => <button key={c} className={`k-cell st${st}`} onClick={() => onOpen(c)}>{c}</button>)}
    </div>
  )
}

// ── The kanji page (a sheet over the screen) ────────────────────────────────────
export function KanjiPage({ ch, onClose, onOpen, onPractice, backTo, prev, onBack }) {
  const [s, lang] = useS()
  const { num } = useT()
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('all')
  const [more, setMore] = useState(false)
  const [tracing, setTracing] = useState(false)
  const [traced, setTraced] = useState(null)
  const [added, setAdded] = useState({})
  const box = useRef(null)
  useEffect(() => {
    setD(null); setTab('all'); setMore(false); setTracing(false); setTraced(null)
    api.kanjiDetail(ch).then(setD).catch(e => setErr(e.message))
    box.current?.scrollTo?.(0, 0)
  }, [ch])

  const words = d ? d.words.filter(w => tab === 'all' || (tab === 'other' ? !w.kind : w.kind === tab)) : []
  const shown = more ? words : words.slice(0, 12)
  return createPortal(
    <div className="k-sheet-back" onClick={onClose}>
      <div className={`k-sheet ${prev ? 'has-prev' : ''}`} ref={box} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={ch}>
        {prev && <button className="chip k-prev" onClick={onBack} aria-label={s.backTo.other}>
          <Icon name="chev" size={14} className="k-prev-ic" /><span className="jp" lang="ja">{prev}</span></button>}
        <button className="icon-btn k-close" onClick={onClose} aria-label={s.close}><Icon name="x" /></button>
        {err && <div className="empty">{err}</div>}
        {!d && !err && <Loading className="loading jp" size={90} text={s.loading} />}
        {d && <>
          <header className="k-page-hero">
            <div className="k-big jp" lang="ja">{d.kanji}</div>
            <div>
              <Meaning k={d} main="div" className="k-kw" sub="k-fa" />
              <div className="chips">
                <span className="lv" style={{ '--lv': `var(--${d.level === 'Other' ? 'MY' : d.level})` }}>{s.level(d.level)}</span>
                <span className="chip">{s.strokesN(num(d.strokes))}</span>
                <span className={`chip k-state-${d.state}`}>{s.states[d.state]}</span>
              </div>
            </div>
          </header>

          <section className="k-block">
            <h3 className="group-title">{s.strokeOrder}</h3>
            <div className="k-stroke-row">
              {tracing
                ? <TracePad hex={d.hex} mode="outline" size={220} onDone={r => { setTraced(r); setTracing(false) }} labels={{ again: s.again, pad: s.pad, giveUp: s.giveUp }} />
                : <StrokeAnimator hex={d.hex} size={180} labels={s.anim} />}
            </div>
            <button className="btn-plain" onClick={() => { setTracing(t => !t); setTraced(null) }}>
              {tracing ? s.strokeOrder : s.trace}</button>
            {traced && <p className="k-traced">{traced.passed ? s.traceDone : s.traceAgain}</p>}
          </section>

          <section className="k-block k-readings">
            <div className="k-reading-col">
              <h3 className="group-title">{s.on}</h3>
              <p className="k-sub">{s.onSub}</p>
              {d.on.length ? d.on.map(r => <div key={r} className="k-reading"><span className="jp" lang="ja">{r}</span><Say text={r} label={s.listen} /></div>)
                : <p className="k-sub">{s.noReading}</p>}
            </div>
            <div className="k-reading-col">
              <h3 className="group-title">{s.kun}</h3>
              <p className="k-sub">{s.kunSub}</p>
              {d.kun.length ? d.kun.map(r => <div key={r} className="k-reading"><Kun r={r} /><Say text={r.replace('.', '')} label={s.listen} /></div>)
                : <p className="k-sub">{s.noReading}</p>}
            </div>
          </section>

          {d.parts.length > 0 && <section className="k-block">
            <h3 className="group-title">{s.parts}</h3>
            <div className="k-parts">
              {d.parts.map(p => (
                <button key={p.part} className="k-part" disabled={!p.kanji} onClick={() => p.kanji && onOpen(p.kanji)}>
                  <span className="jp" lang="ja">{p.part}</span><small dir="auto">{lang === 'fa' ? p.fa : p.en}</small>
                </button>
              ))}
            </div>
          </section>}

          <section className="k-block k-story">
            <h3 className="group-title">{s.story}</h3>
            <p dir="ltr">{d.story}</p>
            {d.draft && <p className="k-draft">{s.draft}</p>}
          </section>

          <section className="k-block">
            <h3 className="group-title">{s.words(num(d.words.length))}</h3>
            <p className="k-know">{s.knowWords(num(d.known_words), num(d.words.length))}</p>
            <div className="k-scope">
              {['all', 'on', 'kun', 'other'].map(t => <button key={t} className={`chip ${tab === t ? 'is-on' : ''}`} onClick={() => { setTab(t); setMore(false) }}>
                {t === 'all' ? s.all : t === 'other' ? s.other : s[t]}</button>)}
            </div>
            <ul className="k-words">
              {shown.map(w => (
                <li key={w.id} className={w.known ? 'is-known' : ''}>
                  <span className="k-w-main" {...wordLink(w)}><b className="jp" lang="ja"><Mark text={w.kanji} ch={d.kanji} /></b>
                    <span className="jp k-w-r" lang="ja">{w.reading}</span></span>
                  <span className="k-w-mean" dir="auto">{meaningOf(w, lang)}</span>
                  <span className="lv" style={{ '--lv': `var(--${w.level})` }}>{w.level}</span>
                  <WordVoice word={w} label={s.listen} />
                  <button className="chip" disabled={w.in_cards || added[w.id]} onClick={() => api.addReview(w.id).then(() => setAdded(a => ({ ...a, [w.id]: 1 }))).catch(() => {})}>
                    {w.in_cards || added[w.id] ? s.inReview : s.addReview}</button>
                </li>
              ))}
            </ul>
            {words.length > shown.length && <button className="btn-text" onClick={() => setMore(true)}>{s.seeAll(num(words.length))}</button>}
          </section>

          {d.like.length > 0 && <section className="k-block">
            <h3 className="group-title">{s.likes}</h3>
            <div className="k-parts">
              {d.like.map(x => <button key={x.kanji} className="k-part" onClick={() => onOpen(x.kanji)}>
                <span className="jp" lang="ja">{x.kanji}</span><small dir="auto">{kw(x, lang)}</small></button>)}
            </div>
          </section>}

          {backTo
            ? <button className="btn" onClick={onClose}>{s.backTo[backTo] || s.backTo.other}</button>
            : <button className="btn" onClick={() => onPractice(d.kanji)}>{s.practice}</button>}
          <p className="k-note">{s.credit}</p>
        </>}
      </div>
    </div>,
    document.body,
  )
}

// ── A lesson: meet 5 kanji, each in 6 calm steps, then a short quiz and a recap ──
const STEPS = ['meet', 'write', 'on', 'kun', 'words', 'check']

// Telegram haptics: a light tick between steps, success / warning on results
export function haptic(kind) {
  const h = window.Telegram?.WebApp?.HapticFeedback
  try {
    if (kind === 'tick') h?.selectionChanged?.()
    else if (kind === 'success' || kind === 'warning' || kind === 'error') h?.notificationOccurred?.(kind)
    else h?.impactOccurred?.(kind || 'light')
  } catch { /* outside Telegram */ }
}

// A recall question about an earlier kanji of this lesson, built from the lesson itself:
// even ones ask "which kanji means…", odd ones "what does this kanji mean".
function recallQ(items, j) {
  const k = items[j]
  const others = items.filter((_, n) => n !== j)
  const pool = [k, ...others.sort(() => Math.random() - .5).slice(0, 3)].sort(() => Math.random() - .5)
  const answer = pool.indexOf(k)
  if (j % 2 === 0) return { type: 'pick_kanji', kanji: k.kanji, en: k.kw, fa: k.fa, kw: k.kw, story: k.story, choices: pool.map(x => x.kanji), answer }
  return { type: 'meaning', kanji: k.kanji, kw: k.kw, fa: k.fa, story: k.story, choices: pool.map(x => ({ en: x.kw, fa: x.fa })), answer }
}

function Lesson({ onDone, onOpen }) {
  const [s, lang] = useS()
  const { num, ratio } = useT()
  const [les, setLes] = useState(null)
  const [i, setI] = useState(-1)         // which kanji (-1: the lesson's cover)
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [phase, setPhase] = useState('learn')   // learn | quiz | done
  const [qi, setQi] = useState(0)
  const [result, setResult] = useState(null)
  const [err, setErr] = useState(null)
  const [recallOf, setRecallOf] = useState(null)  // a kanji from two steps back, recalled before the next one
  const rq = useMemo(() => (les && recallOf != null ? recallQ(les.kanji, recallOf) : null), [les, recallOf])
  useFocus(phase !== 'done')
  useLeaveGuard(i >= 0 && phase !== 'done' && !err, s.leaveLesson)
  useEffect(() => { api.kanjiLesson().then(setLes).catch(e => setErr(e.message)) }, [])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }, [i, step, phase, recallOf])
  useEffect(() => stopAllSounds, [i, step, phase, recallOf])   // a slow clip never plays on the next step
  useEffect(() => { if (phase === 'done') haptic('success') }, [phase])

  if (err) return <div className="empty">{err}</div>
  if (!les) return <Loading className="loading jp" text={s.loading} />
  if (les.blocked) return <div className="empty">{les.blocked === 'backlog' ? s.lessonBacklog(les.due) : s.lessonDoneToday}
    <button className="btn" onClick={onDone}>{s.backHome}</button></div>

  const items = les.kanji
  function finish() {
    api.kanjiLessonDone(items.map(x => x.kanji)).then(r => { setResult(r); setPhase('done') }).catch(e => setErr(e.message))
  }
  const next = () => {
    setDir(1)
    haptic('tick')
    if (step < STEPS.length - 1) { setStep(step + 1); return }
    if (i < items.length - 1) { setI(i + 1); setStep(0); if (i >= 1) setRecallOf(i - 1); return }
    if (les.quiz.length) setPhase('quiz'); else finish()
  }
  const back = () => {
    setDir(-1)
    if (step > 0) setStep(step - 1)
    else if (i > 0) { setI(i - 1); setStep(STEPS.length - 2) }   // back to the words of the kanji before
  }

  if (i < 0) return (
    <div className="k-cover">
      <p className="k-eyebrow">{s.todayKanji}{items[0]?.unit ? ` · ${s.unit(num(items[0].unit))}` : ''}</p>
      <div className="k-cover-row">
        {items.map((x, j) => (
          <div key={x.kanji} className="k-cover-card" style={{ '--d': `${j * 70}ms` }}>
            <span className="k-serif jp" lang="ja">{x.kanji}</span>
            <small dir="auto">{lang === 'fa' ? x.fa : x.kw}</small>
          </div>
        ))}
      </div>
      <ol className="k-cover-steps">
        {s.coverSteps.map((t, j) => <li key={t} style={{ '--d': `${300 + j * 60}ms` }}><span>{num(j + 1)}</span>{t}</li>)}
      </ol>
      <p className="k-note k-center">{s.coverTime}</p>
      <div className="k-actionbar"><button className="btn" onClick={() => { setI(0); setStep(0) }}>{s.startLesson}</button>
        <button className="btn-text k-later" onClick={onDone}>{s.backHome}</button></div>
    </div>
  )

  if (phase === 'done') return (
    <div className="k-done k-done-lesson">
      <Confetti />
      <CatSprite name="dance" size={130} />
      <h2 className="it-title">{s.lessonDone}</h2>
      <p className="k-eyebrow">{s.recap}</p>
      <div className="k-recap">
        {items.map((x, j) => (
          <button key={x.kanji} className="k-recap-card" style={{ '--d': `${j * 80}ms` }} onClick={() => onOpen(x.kanji)}>
            <span className="k-serif jp" lang="ja">{x.kanji}</span>
            <b dir="auto">{lang === 'fa' ? x.fa : x.kw}</b>
            <small className="jp" lang="ja">{[...x.on.slice(0, 1), ...uniqKun(x.kun).slice(0, 1).map(r => r.replace(/[.-]/g, ''))].join('・')}</small>
          </button>
        ))}
      </div>
      <p>{s.lessonAdded(num(result?.added || 0), (result?.words_added || []).join('、'))}</p>
      <button className="btn" onClick={onDone}>{s.backHome}</button>
    </div>
  )
  if (phase === 'quiz') {
    const q = les.quiz[qi]
    return (
      <div>
        <Progress n={les.quiz.length} at={qi} label={s.lessonQuiz} />
        <Question key={qi} q={q} s={s} lang={lang}
          onNext={() => { if (qi < les.quiz.length - 1) setQi(qi + 1); else finish() }} />
      </div>
    )
  }

  const k = items[i]
  const words = k.words || []
  const forKind = kind => {
    const byId = Object.fromEntries(words.map(w => [w.id, w]))
    return k.by_reading.filter(g => g.kind === kind)
      .map(g => ({ ...g, words: g.words.map(id => byId[id]).filter(Boolean).slice(0, 3) }))
  }
  const name = STEPS[step]
  const top = (
    <div className="k-lesson-top">
      <button className="icon-btn small k-back" onClick={back} disabled={(i === 0 && step === 0) || recallOf != null} aria-label={s.backTo.other}>
        <Icon name="chev" size={18} className="k-prev-ic" /></button>
      <div className="k-segs">{items.map((x, j) => <i key={x.kanji} className={j < i ? 'on' : j === i ? 'half' : ''}
        style={j === i ? { '--p': `${((step + 1) / STEPS.length) * 100}%` } : undefined} />)}</div>
      <span className="k-lesson-of">{ratio(i + 1, items.length)}</span>
    </div>
  )
  if (recallOf != null) return (
    <div className="k-lesson">
      {top}
      <div key={`r${recallOf}`} className="k-stage k-recall">
        <p className="k-eyebrow">{s.recallTitle}</p>
        <section className="k-block">
          <Question q={rq} s={s} lang={lang} recall nextLabel={s.recallNext(items[i].kanji)}
            onNext={() => setRecallOf(null)} />
        </section>
      </div>
    </div>
  )
  return (
    <div className="k-lesson">
      {top}

      {name !== 'meet' && name !== 'check' && (
        <div className="k-mini-hero" onClick={() => onOpen(k.kanji)}>
          <span className="k-serif jp" lang="ja">{k.kanji}</span>
          <span><Meaning k={k} main="b" sub="" /></span>
          <span className="k-step-name">{s.steps[step]}</span>
        </div>
      )}

      <div key={`${i}-${step}`} className={`k-stage ${dir > 0 ? 'from-right' : 'from-left'}`}>
        {name === 'meet' && <LessonMeet k={k} s={s} onNext={next} />}
        {name === 'write' && <LessonStrokes k={k} s={s} onNext={next} />}
        {(name === 'on' || name === 'kun') && <LessonReadings k={k} kind={name} s={s} groups={forKind(name)} onNext={next} />}
        {name === 'words' && <>
          <section className="k-block">
            <h3 className="group-title">{s.words(num(words.length))}</h3>
            <ul className="k-words">
              {words.slice(0, 8).map(w => (
                <li key={w.id}>
                  <span className="k-w-main"><b className="jp" lang="ja"><Mark text={w.kanji} ch={k.kanji} /></b><span className="jp k-w-r" lang="ja">{w.reading}</span></span>
                  <span className="k-w-mean" dir="auto">{meaningOf(w, lang)}</span>
                  <WordVoice word={w} label={s.listen} />
                </li>
              ))}
            </ul>
            {words.length > 8 && <button className="btn-text" onClick={() => onOpen(k.kanji)}>{s.seeAll(num(words.length))}</button>}
          </section>
          <div className="k-actionbar"><button className="btn" onClick={next}>{s.next}</button></div>
        </>}
        {name === 'check' && <section className="k-block">
          <h3 className="group-title">{s.check}</h3>
          <Question q={{ ...k.check, kanji: k.kanji, story: k.story }} s={s} lang={lang} recall onNext={next} />
        </section>}
      </div>
    </div>
  )
}

// A kanji's meaning in both languages, the reader's own one first and bigger
function Meaning({ k, main: Main, className = '', sub }) {
  const { lang } = useT()
  const en = <span dir="ltr" lang="en">{k.kw}</span>, fa = k.fa && <span className="fa" lang="fa" dir="rtl">{k.fa}</span>
  const first = lang === 'fa' && fa ? fa : en, second = first === fa ? en : fa
  const Sub = Main === 'b' ? 'small' : 'div'
  return <><Main className={className || undefined}>{first}</Main>{second && <Sub className={sub || undefined}>{second}</Sub>}</>
}

// The first look: the kanji drawn in front of you, its meaning, its parts and its story
function LessonMeet({ k, s, onNext }) {
  const { lang } = useT()
  return (
    <section className="k-meet">
      <p className="k-eyebrow">{s.meet}</p>
      <div className="k-meet-anim"><StrokeAnimator hex={k.hex} size={210} labels={s.anim} /></div>
      <Meaning k={k} main="h2" className="k-meet-kw" sub="k-meet-fa" />
      {k.parts.length > 0 && <div className="k-parts k-center">
        {k.parts.map(p => <span key={p.part} className="k-part is-static"><span className="jp" lang="ja">{p.part}</span><small dir="auto">{lang === 'fa' ? p.fa || p.en : p.en}</small></span>)}
      </div>}
      <blockquote className="k-meet-story" dir="ltr">{k.story}</blockquote>
      <p className="k-meet-read jp" lang="ja">
        {k.on.slice(0, 2).map(r => <span key={r} className="k-pill on">{r}</span>)}
        {uniqKun(k.kun).slice(0, 2).map(r => <span key={r} className="k-pill kun"><Kun r={r} /></span>)}
      </p>
      <div className="k-actionbar"><button className="btn" onClick={onNext}>{s.next}</button></div>
    </section>
  )
}

function LessonStrokes({ k, s, onNext }) {
  const [stage, setStage] = useState('trace')     // trace → memory → done
  return (
    <section className="k-block">
      <h3 className="group-title">{stage === 'trace' ? s.watch : stage === 'memory' ? s.fromMemory : s.traceDone}</h3>
      <div className="k-stroke-row">
        {stage !== 'done'
          ? <TracePad key={stage} hex={k.hex} mode={stage === 'trace' ? 'outline' : 'memory'} size={250}
              labels={{ again: s.again, pad: s.pad, giveUp: s.giveUp }} onDone={() => setStage(stage === 'trace' ? 'memory' : 'done')} />
          : <div className="k-written jp" lang="ja">{k.kanji}</div>}
      </div>
      <div className="k-actionbar">
        {stage === 'done' ? <button className="btn" onClick={onNext}>{s.next}</button>
          : <button className="btn-plain" onClick={onNext}>{s.skip}</button>}
      </div>
    </section>
  )
}

function LessonReadings({ k, kind, s, groups, onNext }) {
  const [, lang] = useS()
  const list = kind === 'on' ? k.on : uniqKun(k.kun)
  return (
    <section className="k-block">
      <h3 className="group-title">{s[kind]}</h3>
      <p className="k-sub">{kind === 'on' ? s.onSub : s.kunSub}</p>
      {!list.length && <p className="k-sub">{s.noReading}</p>}
      <div className="k-reading-list">
        {list.map(r => <button key={r} className={`k-pill big ${kind}`} onClick={() => speak(r.replace('.', ''))}>
          {kind === 'on' ? <span className="jp" lang="ja">{r}</span> : <Kun r={r} />}</button>)}
      </div>
      {list.length > 0 && canSpeak && <p className="k-sub">{s.tapToHear}</p>}
      {groups.map(g => (
        <div key={g.reading} className="k-rgroup">
          <div className="k-rgroup-h jp" lang="ja">{g.reading}</div>
          <ul className="k-words">
            {g.words.map(w => <li key={w.id}>
              <span className="k-w-main"><b className="jp" lang="ja"><Mark text={w.kanji} ch={k.kanji} /></b><span className="jp k-w-r" lang="ja">{w.reading}</span></span>
              <span className="k-w-mean" dir="auto">{meaningOf(w, lang)}</span>
              <WordVoice word={w} label={s.listen} />
            </li>)}
          </ul>
        </div>
      ))}
      <div className="k-actionbar"><button className="btn" onClick={onNext}>{s.next}</button></div>
    </section>
  )
}

// ── Flashcards: flip, say if you knew it; the ones you didn't come back at the end ──
function Flashcards({ scope, onDone, onOpen, onAgain }) {
  const [s, lang] = useS()
  const arrow = lang === 'fa' ? '←' : '→'
  const { num } = useT()
  const [deck, setDeck] = useState(null)
  const [i, setI] = useState(0)
  const [flip, setFlip] = useState(false)
  const [first, setFirst] = useState({})       // kanji → knew it the first time
  const [err, setErr] = useState(null)
  useFocus(!!deck && i < deck.length)
  useLeaveGuard(!!deck && i > 0 && i < deck.length, s.leavePractice)
  useEffect(() => { api.kanjiCards(scope, 15).then(d => setDeck(d.cards)).catch(e => setErr(e.message)) }, [scope])
  if (err) return <div className="empty">{err}<button className="btn" onClick={onDone}>{s.backHome}</button></div>
  if (!deck) return <Loading className="loading jp" text={s.loading} />
  if (!deck.length) return <div className="empty"><CatSprite name="lazy" size={120} />{s.emptyLearned}<button className="btn" onClick={onDone}>{s.backHome}</button></div>
  const total = Object.keys(first).length
  if (i >= deck.length) {
    const known = Object.values(first).filter(Boolean).length
    return (
      <div className="k-done">
        <CatSprite name="dance" size={130} />
        <h2 className="it-title">{s.practiceDone}</h2>
        <p>{s.cardsDone(num(known), num(total))}</p>
        <button className="btn" onClick={onAgain}>{s.moreRound}</button>
        <button className="btn-text" onClick={onDone}>{s.backHome}</button>
      </div>
    )
  }
  const c = deck[i]
  function answer(knew) {
    setFirst(f => (c.kanji in f ? f : { ...f, [c.kanji]: knew }))
    if (!knew) setDeck(d => [...d, c])
    setFlip(false)
    setTimeout(() => setI(i + 1), 120)
  }
  return (
    <div className="k-flash-wrap">
      <Progress n={deck.length} at={i} label={s.prac.flash[0]} />
      <button className={`k-flash ${flip ? 'is-flipped' : ''}`} onClick={() => setFlip(f => !f)} aria-label={s.flip}>
        <span className="k-flash-face front">
          <span className="k-serif jp" lang="ja">{c.kanji}</span>
          <small>{s.flip}</small>
        </span>
        <span className="k-flash-face back">
          <span className="k-serif small jp" lang="ja">{c.kanji}</span>
          <b dir="auto">{kw(c, lang)}</b>
          <span className="k-meet-read jp" lang="ja">
            {c.on.slice(0, 2).map(r => <span key={r} className="k-pill on">{r}</span>)}
            {uniqKun(c.kun).slice(0, 2).map(r => <span key={r} className="k-pill kun"><Kun r={r} /></span>)}
          </span>
          {c.words.map(w => <span key={w.id} className="k-flash-word"><span className="jp" lang="ja"><Mark text={w.kanji} ch={c.kanji} />【{w.reading}】</span> <span dir="auto">{meaningOf(w, lang)}</span></span>)}
        </span>
      </button>
      <div className="k-flash-btns">
        <button className="btn-plain" disabled={!flip} onClick={() => answer(false)}>{s.notYet}</button>
        <button className="btn" disabled={!flip} onClick={() => answer(true)}>{s.knewIt}</button>
      </div>
      <button className="btn-text k-open" onClick={() => onOpen(c.kanji)}>{c.kanji} {arrow}</button>
    </div>
  )
}

function Progress({ n, at, label, right }) {
  const { ratio } = useT()
  return (
    <div className="k-qbar">
      <span>{label}</span>
      <div className="progress"><div className="progress-fill" style={{ width: `${100 * at / n}%` }} /></div>
      <span>{ratio(at + 1, n)}</span>
      {right}
    </div>
  )
}

// ── Reviews: every due kanji, its checks in a row, then graded ────────────────────
const CHECK = { meaning: 'meaning', reading_word: 'reading', word: 'word', write: 'write' }

function Review({ onDone, onOpen }) {
  const [s, lang] = useS()
  const { num } = useT()
  const [data, setData] = useState(null)
  const [i, setI] = useState(0)
  const [qi, setQi] = useState(0)
  const [res, setRes] = useState({})
  const [graded, setGraded] = useState(null)
  const [log, setLog] = useState([])
  const [err, setErr] = useState(null)
  const [queue, setQueue] = useState([])         // today's kanji, plus each missed one once more at the end
  useEffect(() => { api.kanjiReview().then(d => { setData(d); setQueue(d.items) }).catch(e => setErr(e.message)) }, [])
  useFocus(!!data && i < queue.length)
  useLeaveGuard(!!data && i < queue.length && !err, s.leaveReview)

  if (err) return <div className="empty">{err}</div>
  if (!data) return <Loading className="loading jp" text={s.loading} />
  const item = queue[i]
  if (!item) return (
    <div className="k-done">
      {log.some(x => x.passed) && <Confetti count={28} />}
      <CatSprite name="dance" size={140} />
      <p className={`k-done-score ${log.filter(x => x.passed).length * 2 >= log.length ? '' : 'low'}`}>{s.reviewScore(num(log.filter(x => x.passed).length), num(log.length))}</p>
      <h2 className="it-title">{s.reviewDone}</h2>
      <ul className="k-review-log">{log.map(x => <li key={x.kanji} className={x.passed ? 'ok' : 'no'}>
        <button className="jp" lang="ja" onClick={() => onOpen(x.kanji)}>{x.kanji}</button>
        <span>{x.became === 'mastered' ? s.becameMastered : x.became === 'locked' ? s.becameLocked : x.passed ? s.passed : s.missed}</span></li>)}</ul>
      <button className="btn" onClick={onDone}>{s.backHome}</button>
    </div>
  )
  const q = item.questions[qi]
  function answered(ok) { setRes(r => ({ ...r, [CHECK[q.type] || q.type]: ok })) }
  function nextQ() {
    if (qi < item.questions.length - 1) { setQi(qi + 1); return }
    const all = { ...res }
    if (item.retry) {                 // a second go at a missed kanji: practice only, not graded again
      const ok = Object.values(all).every(Boolean)
      haptic(ok ? 'success' : 'warning')
      setGraded({ kanji: item.kanji, passed: ok, retry: true })
      return
    }
    api.kanjiGrade(item.kanji, all).then(g => {
      haptic(g.passed ? 'success' : 'warning')
      setGraded(g); setLog(l => [...l, g])
      if (!g.passed) setQueue(q2 => [...q2, { ...item, retry: true }])
    }).catch(e => setErr(e.message))
  }
  function nextItem() { setGraded(null); setRes({}); setQi(0); setI(i + 1); window.scrollTo(0, 0) }

  return (
    <div>
      <Progress n={queue.length} at={i} label={item.retry ? s.retryTitle : s.reviewTitle} />
      {graded ? (
        <div className={`k-graded ${graded.passed ? 'ok' : 'no'}`}>
          <div className="k-big jp" lang="ja">{item.kanji}</div>
          <b>{graded.retry ? (graded.passed ? s.retryOk : s.retryNo) : graded.became === 'mastered' ? s.becameMastered : graded.became === 'locked' ? s.becameLocked : graded.passed ? s.passed : s.missed}</b>
          {!graded.passed && !graded.retry && <small className="k-graded-note">{s.comesBack}</small>}
          <p dir="auto">{kw(item.info, lang)} · <span className="jp" lang="ja">{item.info.on.concat(item.info.kun).slice(0, 4).join('、')}</span></p>
          <p className="k-story-line" dir="ltr">{item.info.story}</p>
          <button className="btn" onClick={nextItem}>{s.next}</button>
        </div>
      ) : <Question key={`${i}-${qi}`} q={q} s={s} lang={lang} recall onAnswer={answered} onNext={nextQ} />}
      <p className="k-note">{num(data.due)} · {s.reviewsFirst}</p>
    </div>
  )
}

// ── A kanji quiz or practice round (a section, a scope; mock tests and speed rounds are timed) ──
function QuizRun({ section, scope, count, timed, speed, practice: forced, onDone, onOpen, onAgain }) {
  const [s, lang] = useS()
  const arrow = lang === 'fa' ? '←' : '→'
  const { num } = useT()
  const [qs, setQs] = useState(null)
  const [practice, setPractice] = useState(!!forced || !!speed)
  const [i, setI] = useState(0)
  const [right, setRight] = useState(0)
  const [hearts, setHearts] = useState(null)
  const [end, setEnd] = useState(null)
  const [left, setLeft] = useState(speed ? 60 : timed ? count * 45 : null)
  const [err, setErr] = useState(null)
  const answeredN = useRef(0)
  const rightN = useRef(0)
  useFocus(!!qs && !end)
  useLeaveGuard(!!qs?.length && !end && !err, practice ? s.leavePractice : s.leaveQuiz)
  useEffect(() => {
    api.kanjiQuiz(section, scope, count).then(d => {
      setQs(d.questions)
      if (d.practice || forced) setPractice(true)
      else api.me().then(m => setHearts(m.hearts)).catch(() => {})
    }).catch(e => setErr(e.message))
  }, [section, scope, count])     // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (left == null || end || !qs?.length) return
    if (left <= 0) { finish(); return }
    const t = setTimeout(() => setLeft(x => x - 1), 1000)
    return () => clearTimeout(t)
  }, [left, end, qs])            // eslint-disable-line react-hooks/exhaustive-deps

  function finish() {
    if (end) return
    const n = Math.max(answeredN.current, 1)
    api.kanjiFinish(section, scope, rightN.current, n).then(setEnd).catch(e => setErr(e.message))
  }

  if (err) return <div className="empty">{err}<button className="btn" onClick={onDone}>{s.backHome}</button></div>
  if (!qs) return <Loading className="loading jp" text={s.loading} />
  if (!qs.length) return <div className="empty"><CatSprite name="lazy" size={120} />{scope === 'weak' ? s.weakEmpty : s.emptyLearned}<button className="btn" onClick={onDone}>{s.backHome}</button></div>
  if (end) return (
    <div className="k-done">
      <CatSprite name={end.pct >= 80 ? 'dance' : 'oops'} once={end.pct < 80} size={140} />
      <h2 className="it-title">{speed ? s.speedDone(num(end.correct)) : s.result(num(end.correct), num(end.total))}</h2>
      {end.test && <p><b>{end.test.passed ? s.testPassed : s.testNot}</b> {s.best(num(end.test.best))}</p>}
      {end.paw_earned > 0 && <p className="paw-earned"><Art id="icon_paw" size={20} /> {s.paw(num(end.paw_earned))}</p>}
      {practice && <button className="btn" onClick={onAgain}>{s.moreRound}</button>}
      <button className={practice ? 'btn-text' : 'btn'} onClick={onDone}>{s.backHome}</button>
    </div>
  )
  const outOfHearts = !practice && hearts && hearts.hearts <= 0
  const q = qs[i]
  const title = scope.startsWith('k:') ? scope.slice(2) : scope.startsWith('m') ? s.milestone(scope.slice(1))
    : s.prac[section] ? s.prac[section][0] : scope === 'weak' ? s.weakKanji
    : `${s.sections[section]} · ${scope === 'learned' ? s.myKanji : scope}`
  return (
    <div>
      <Progress n={speed ? 60 : qs.length} at={speed ? 60 - left : i} label={title}
        right={<>{left != null && <span className={`k-timer ${left <= 10 ? 'is-low' : ''}`}>{s.time(left)}</span>}
          {speed && <span className="k-score">✓ {num(right)}</span>}
          {hearts && !practice && <HeartRow hearts={hearts.hearts} max={hearts.max} small />}</>} />
      {outOfHearts ? (
        <div className="empty">{s.noHearts}<button className="btn" onClick={finish}>{s.continue}</button></div>
      ) : (
        <Question key={i} q={q} s={s} lang={lang} auto={!!speed}
          onAnswer={ok => {
            answeredN.current += 1
            if (ok) { rightN.current += 1; setRight(r => r + 1) }
            if (!practice) api.kanjiAnswer(ok).then(r => setHearts(r.hearts)).catch(() => {})
          }}
          onNext={() => { if (i < qs.length - 1) setI(i + 1); else finish() }} />
      )}
      {!speed && q.type !== 'match' && <button className="btn-text k-open" onClick={() => onOpen(q.kanji)}>{q.kanji} {arrow}</button>}
    </div>
  )
}
