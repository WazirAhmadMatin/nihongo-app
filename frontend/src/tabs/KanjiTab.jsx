// Kanji: lessons of 5 kanji (strokes, on'yomi, kun'yomi, words), spaced reviews toward mastery,
// a kanji page for every kanji, and kanji quizzes by section (incl. JLPT-style questions).
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { useT } from '../i18n'
import { Art } from '../art'
import Icon from '../Icon'
import WordVoice from '../WordVoice'
import { HeartRow } from '../quiz/Hearts'
import { StrokeAnimator, TracePad } from '../kanji/Strokes'
import Question, { Mark } from '../kanji/Question'
import { KS } from '../kanji/strings'
import '../kanji/kanji.css'

const useS = () => { const { lang } = useT(); return [KS[lang] || KS.en, lang] }
const meaningOf = (w, lang) => (lang === 'fa' && w?.persian) || w?.english || ''
const kw = (d, lang) => (lang === 'fa' ? d?.fa : d?.kw) || ''
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1', 'Other']
const SECTIONS = ['onyomi', 'kunyomi', 'words', 'meaning', 'strokes', 'jlpt', 'mixed']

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

// kun'yomi as KANJIDIC writes it: やす.む → stem やす + okurigana む (greyed)
function Kun({ r }) {
  const [stem, oku] = r.replace(/^-|-$/g, '').split('.')
  return <span className="jp" lang="ja">{stem}{oku && <span className="k-oku">{oku}</span>}</span>
}

export default function KanjiTab() {
  const [s] = useS()
  const [view, setView] = useState({ name: 'home' })
  const [page, setPage] = useState(null)              // the kanji page, over any view
  const [o, setO] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => api.kanji().then(d => { setO(d); setErr(null) }).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  const home = () => { setView({ name: 'home' }); load(); window.scrollTo(0, 0) }

  let body
  if (err) body = <div className="empty"><Art id="offline" size={120} />{err}</div>
  else if (!o) body = <div className="loading jp"><Art id="loading" size={120} />{s.loading}</div>
  else if (view.name === 'lesson') body = <Lesson onDone={home} onOpen={setPage} />
  else if (view.name === 'review') body = <Review onDone={home} onOpen={setPage} />
  else if (view.name === 'quiz') body = <QuizRun {...view} onDone={home} onOpen={setPage} />
  else body = <Home o={o} setO={setO} go={v => { setView(v); window.scrollTo(0, 0) }} onOpen={setPage} />

  return (
    <div className="screen kanji-screen">
      {body}
      {page && <KanjiPage ch={page} onClose={() => setPage(null)} onOpen={setPage}
        onPractice={ch => { setPage(null); setView({ name: 'quiz', section: 'mixed', scope: `k:${ch}`, count: 8 }) }} />}
    </div>
  )
}

// ── Home of the section ─────────────────────────────────────────────────────────
function Home({ o, setO, go, onOpen }) {
  const [s, lang] = useS()
  const { num } = useT()
  const [scope, setScope] = useState(o.learned ? 'learned' : 'N5')
  const [mock, setMock] = useState(false)
  const [q, setQ] = useState('')
  const [miss, setMiss] = useState(false)
  const plan = o.plan
  const goal = plan || 700

  if (!plan) return (
    <div className="k-home">
      <h1 className="it-title jp" lang="ja">漢字</h1>
      <p className="it-sub">{s.lede}</p>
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
    </div>
  )

  const pct = Math.min(100, Math.round(100 * o.mastered / goal))
  const blocked = o.lesson_blocked
  return (
    <div className="k-home">
      <section className="k-hero">
        <div className="k-hero-top">
          <div>
            <h1 className="it-title">{s.mastered(num(o.mastered), num(goal))}</h1>
            <p className="it-sub">{s.learned(num(o.learned))} · {s.locked(num(o.locked))}</p>
          </div>
          <div className="k-hero-kanji jp" lang="ja" aria-hidden="true">漢</div>
        </div>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        {o.pace && <p className="k-pace">{s.dayOf(num(o.pace.day))} · {s.ahead(o.pace.ahead_days)}</p>}
        <div className="k-plan-switch">
          {[600, 700].map(p => <button key={p} className={`chip ${plan === p ? 'is-on' : ''}`} onClick={() => api.kanjiPlan(p).then(setO)}>{num(p)}</button>)}
        </div>
      </section>

      <h2 className="group-title">{s.today}</h2>
      <ol className="today-steps">
        <li>
          <button className={`step ${o.due ? 'is-next' : 'is-done'}`} disabled={!o.due} onClick={() => go({ name: 'review' })}>
            <span className="step-dot">{o.due ? num(o.due) : <Icon name="check" size={16} />}</span>
            <span className="step-text"><b>{s.reviews}</b><span>{o.due ? s.reviewsFirst : s.reviewsDue(0)}</span></span>
            {o.due ? <span className="step-go">{s.start}</span> : null}
          </button>
        </li>
        <li>
          <button className={`step ${!o.due && !blocked ? 'is-next' : ''} ${blocked === 'today' ? 'is-done' : ''}`} disabled={!!blocked || !o.next.length}
            onClick={() => go({ name: 'lesson' })}>
            <span className="step-dot jp" lang="ja">{blocked === 'today' ? <Icon name="check" size={16} /> : '新'}</span>
            <span className="step-text"><b>{s.lesson}</b>
              <span>{blocked === 'backlog' ? s.lessonBacklog(num(o.due)) : blocked === 'today' ? s.lessonDoneToday
                : <span className="jp" lang="ja">{o.next.map(x => x.kanji).join(' ')}</span>}</span></span>
            {!blocked && !o.due && <span className="step-go">{s.start}</span>}
          </button>
        </li>
      </ol>

      {o.milestone && (
        <button className="step k-milestone" onClick={() => go({ name: 'quiz', section: 'mixed', scope: `m${o.milestone}`, count: 20 })}>
          <span className="step-dot"><Icon name="trophy" size={18} /></span>
          <span className="step-text"><b>{s.milestone(num(o.milestone))}</b><span>{s.milestoneSub}</span></span>
          <span className="step-go">{s.start}</span>
        </button>
      )}

      <h2 className="group-title">{s.quizTitle}</h2>
      <div className="k-scope">
        <button className={`chip ${scope === 'learned' ? 'is-on' : ''}`} onClick={() => setScope('learned')}>{s.myKanji}</button>
        {LEVELS.slice(0, 5).map(lv => <button key={lv} className={`chip ${scope === lv ? 'is-on' : ''}`} onClick={() => setScope(lv)}>{lv}</button>)}
      </div>
      <label className="k-mock"><input type="checkbox" checked={mock} onChange={e => setMock(e.target.checked)} /> {s.mock}</label>
      <div className="k-sections">
        {SECTIONS.map(sec => (
          <button key={sec} className={`k-section k-sec-${sec}`} disabled={scope === 'learned' && !o.learned}
            onClick={() => go({ name: 'quiz', section: sec, scope, count: mock ? 20 : 10, timed: mock })}>
            <b>{s.sections[sec]}</b><span>{s.sectionSub[sec]}</span>
          </button>
        ))}
      </div>
      {scope === 'learned' && !o.learned && <p className="k-note">{s.emptyLearned}</p>}

      <h2 className="group-title">{s.levels}</h2>
      <ul className="k-levels">
        {o.levels.filter(l => l.level !== 'Other').map(l => (
          <li key={l.level} className="k-level" style={{ '--lv': `var(--${l.level})` }}>
            <span className="lv">{l.level}</span>
            <span className="k-level-bar"><i style={{ width: `${100 * l.learned / l.total}%` }} /><i className="m" style={{ width: `${100 * l.mastered / l.total}%` }} /></span>
            <span className="k-level-n">{num(l.mastered)}/{num(l.total)}</span>
            <button className="chip" onClick={() => go({ name: 'quiz', section: 'mixed', scope: l.level, count: 20 })}>
              {l.test != null ? s.best(num(l.test)) : s.testTake}
            </button>
          </li>
        ))}
      </ul>

      <h2 className="group-title">{s.map}</h2>
      <form className="k-search" onSubmit={e => { e.preventDefault(); const c = find(o, q); setMiss(!c); if (c) onOpen(c) }}>
        <Icon name="search" size={18} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={s.search} enterKeyHint="search" />
      </form>
      {miss && <p className="k-note">{s.notFound}</p>}
      <KanjiMap o={o} onOpen={onOpen} />
      <p className="k-note">{s.draft}<br />{s.credit}</p>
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
function KanjiPage({ ch, onClose, onOpen, onPractice }) {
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
      <div className="k-sheet" ref={box} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={ch}>
        <button className="icon-btn k-close" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        {err && <div className="empty">{err}</div>}
        {!d && !err && <div className="loading jp">{s.loading}</div>}
        {d && <>
          <header className="k-page-hero">
            <div className="k-big jp" lang="ja">{d.kanji}</div>
            <div>
              <div className="k-kw">{d.kw}</div>
              <div className="k-fa fa" lang="fa" dir="rtl">{d.fa}</div>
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
                ? <TracePad hex={d.hex} mode="outline" size={220} onDone={r => { setTraced(r); setTracing(false) }} labels={{ again: s.again, pad: s.pad }} />
                : <StrokeAnimator hex={d.hex} size={180} />}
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
                  <span className="k-w-main"><b className="jp" lang="ja"><Mark text={w.kanji} ch={d.kanji} /></b>
                    <span className="jp k-w-r" lang="ja">{w.reading}</span></span>
                  <span className="k-w-mean" dir="auto">{meaningOf(w, lang)}</span>
                  <span className="lv" style={{ '--lv': `var(--${w.level})` }}>{w.level}</span>
                  <WordVoice word={w} label={s.listen} />
                  <button className="chip" disabled={w.known || added[w.id]} onClick={() => api.addReview(w.id).then(() => setAdded(a => ({ ...a, [w.id]: 1 }))).catch(() => {})}>
                    {w.known || added[w.id] ? s.inReview : s.addReview}</button>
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

          <button className="btn" onClick={() => onPractice(d.kanji)}>{s.practice}</button>
          <p className="k-note">{s.credit}</p>
        </>}
      </div>
    </div>,
    document.body,
  )
}

// ── A lesson: 5 kanji × (strokes, on'yomi, kun'yomi, words, check), then a short quiz ──
function Lesson({ onDone, onOpen }) {
  const [s, lang] = useS()
  const { num } = useT()
  const [les, setLes] = useState(null)
  const [i, setI] = useState(0)          // which kanji
  const [step, setStep] = useState(0)    // which step of it
  const [phase, setPhase] = useState('learn')   // learn | quiz | done
  const [qi, setQi] = useState(0)
  const [result, setResult] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { api.kanjiLesson().then(setLes).catch(e => setErr(e.message)) }, [])

  if (err) return <div className="empty">{err}</div>
  if (!les) return <div className="loading jp">{s.loading}</div>
  if (les.blocked) return <div className="empty">{les.blocked === 'backlog' ? s.lessonBacklog(les.due) : s.lessonDoneToday}
    <button className="btn" onClick={onDone}>{s.backHome}</button></div>

  const items = les.kanji
  const k = items[i]
  const next = () => {
    if (step < 4) { setStep(step + 1); window.scrollTo(0, 0); return }
    if (i < items.length - 1) { setI(i + 1); setStep(0); window.scrollTo(0, 0); return }
    setPhase(les.quiz.length ? 'quiz' : 'finish')
    if (!les.quiz.length) finish()
  }
  function finish() {
    api.kanjiLessonDone(items.map(x => x.kanji)).then(r => { setResult(r); setPhase('done') }).catch(e => setErr(e.message))
  }

  if (phase === 'done') return (
    <div className="k-done">
      <Art id="done" size={140} />
      <h2 className="it-title">{s.lessonDone}</h2>
      <div className="k-done-kanji jp" lang="ja">{items.map(x => <button key={x.kanji} onClick={() => onOpen(x.kanji)}>{x.kanji}</button>)}</div>
      <p>{s.lessonAdded(num(result?.added || 0), (result?.words_added || []).join('、'))}</p>
      <button className="btn" onClick={onDone}>{s.backHome}</button>
    </div>
  )
  if (phase === 'quiz' || phase === 'finish') {
    const q = les.quiz[qi]
    if (!q) return <div className="loading jp">{s.loading}</div>
    return (
      <div>
        <Progress n={les.quiz.length} at={qi} label={s.lessonQuiz} />
        <Question key={qi} q={q} s={s} lang={lang}
          onNext={() => { if (qi < les.quiz.length - 1) setQi(qi + 1); else finish() }} />
      </div>
    )
  }

  const words = k.words || []
  const forKind = kind => {
    const groups = k.by_reading.filter(g => g.kind === kind)
    const byId = Object.fromEntries(words.map(w => [w.id, w]))
    return groups.map(g => ({ ...g, words: g.words.map(id => byId[id]).filter(Boolean).slice(0, 3) }))
  }
  return (
    <div className="k-lesson">
      <div className="k-lesson-top">
        <span className="k-lesson-of">{s.lessonOf(num(i + 1), num(items.length))}</span>
        <div className="k-segs">{items.map((x, j) => <i key={x.kanji} className={j < i ? 'on' : j === i ? 'half' : ''}
          style={j === i ? { '--p': `${(step + 1) * 20}%` } : undefined} />)}</div>
      </div>
      <div className="k-steps-mini">{s.steps.map((t, j) => <span key={t} className={j === step ? 'on' : j < step ? 'done' : ''}>{t}</span>)}</div>

      <div className="k-lesson-hero">
        <div className="k-big jp" lang="ja" onClick={() => onOpen(k.kanji)}>{k.kanji}</div>
        <div><div className="k-kw">{k.kw}</div><div className="k-fa fa" lang="fa" dir="rtl">{k.fa}</div></div>
      </div>

      {step === 0 && <LessonStrokes k={k} s={s} onNext={next} />}
      {step === 1 && <LessonReadings k={k} kind="on" s={s} groups={forKind('on')} onNext={next} />}
      {step === 2 && <LessonReadings k={k} kind="kun" s={s} groups={forKind('kun')} onNext={next} />}
      {step === 3 && <>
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
        <button className="btn" onClick={next}>{s.next}</button>
      </>}
      {step === 4 && <section className="k-block">
        <h3 className="group-title">{s.check}</h3>
        <Question key={k.kanji} q={{ ...k.check, kanji: k.kanji, story: k.story }} s={s} lang={lang} onNext={next} />
      </section>}
    </div>
  )
}

function LessonStrokes({ k, s, onNext }) {
  const [stage, setStage] = useState('watch')     // watch → trace → memory
  return (
    <section className="k-block">
      <h3 className="group-title">{stage === 'memory' ? s.fromMemory : s.watch}</h3>
      <div className="k-stroke-row">
        {stage === 'watch' && <StrokeAnimator hex={k.hex} size={200} />}
        {stage !== 'watch' && <TracePad key={stage} hex={k.hex} mode={stage === 'trace' ? 'outline' : 'memory'} size={240}
          labels={{ again: s.again, pad: s.pad }}
          onDone={() => setStage(stage === 'trace' ? 'memory' : 'done')} />}
      </div>
      <div className="k-parts">
        {k.parts.map(p => <span key={p.part} className="k-part is-static"><span className="jp" lang="ja">{p.part}</span><small>{p.en}</small></span>)}
      </div>
      <p className="k-story-line" dir="ltr">{k.story}</p>
      {stage === 'watch' && <button className="btn" onClick={() => setStage('trace')}>{s.trace}</button>}
      {stage === 'done' && <button className="btn" onClick={onNext}>{s.next}</button>}
      {(stage === 'trace' || stage === 'memory') && <button className="btn-text" onClick={onNext}>{s.skip}</button>}
    </section>
  )
}

function LessonReadings({ k, kind, s, groups, onNext }) {
  const [, lang] = useS()
  const list = kind === 'on' ? k.on : k.kun
  return (
    <section className="k-block">
      <h3 className="group-title">{s[kind]}</h3>
      <p className="k-sub">{kind === 'on' ? s.onSub : s.kunSub}</p>
      {!list.length && <p className="k-sub">{s.noReading}</p>}
      <div className="k-reading-list">
        {list.map(r => <div key={r} className="k-reading big">{kind === 'on' ? <span className="jp" lang="ja">{r}</span> : <Kun r={r} />}
          <Say text={r.replace('.', '')} label={s.listen} /></div>)}
      </div>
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
      <button className="btn" onClick={onNext}>{s.next}</button>
    </section>
  )
}

function Progress({ n, at, label, right }) {
  return (
    <div className="k-qbar">
      <span>{label}</span>
      <div className="progress"><div className="progress-fill" style={{ width: `${100 * at / n}%` }} /></div>
      <span>{at + 1}/{n}</span>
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
  useEffect(() => { api.kanjiReview().then(setData).catch(e => setErr(e.message)) }, [])

  if (err) return <div className="empty">{err}</div>
  if (!data) return <div className="loading jp">{s.loading}</div>
  const item = data.items[i]
  if (!item) return (
    <div className="k-done">
      <Art id="done" size={140} />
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
    api.kanjiGrade(item.kanji, res).then(g => { setGraded(g); setLog(l => [...l, g]) }).catch(e => setErr(e.message))
  }
  function nextItem() { setGraded(null); setRes({}); setQi(0); setI(i + 1); window.scrollTo(0, 0) }

  return (
    <div>
      <Progress n={data.items.length} at={i} label={s.reviewTitle} />
      {graded ? (
        <div className={`k-graded ${graded.passed ? 'ok' : 'no'}`}>
          <div className="k-big jp" lang="ja">{item.kanji}</div>
          <b>{graded.became === 'mastered' ? s.becameMastered : graded.became === 'locked' ? s.becameLocked : graded.passed ? s.passed : s.missed}</b>
          <p dir="auto">{kw(item.info, lang)} · <span className="jp" lang="ja">{item.info.on.concat(item.info.kun).slice(0, 4).join('、')}</span></p>
          <p className="k-story-line" dir="ltr">{item.info.story}</p>
          <button className="btn" onClick={nextItem}>{s.next}</button>
        </div>
      ) : <Question key={`${i}-${qi}`} q={q} s={s} lang={lang} onAnswer={answered} onNext={nextQ} />}
      <p className="k-note">{num(data.due)} · {s.reviewsFirst}</p>
    </div>
  )
}

// ── A kanji quiz (a section, a scope; optionally a timed mock test) ───────────────
function QuizRun({ section, scope, count, timed, onDone, onOpen }) {
  const [s, lang] = useS()
  const { num } = useT()
  const [qs, setQs] = useState(null)
  const [i, setI] = useState(0)
  const [right, setRight] = useState(0)
  const [hearts, setHearts] = useState(null)
  const [end, setEnd] = useState(null)
  const [left, setLeft] = useState(timed ? count * 45 : null)
  const [err, setErr] = useState(null)
  const answeredN = useRef(0)
  useEffect(() => {
    api.kanjiQuiz(section, scope, count).then(d => setQs(d.questions)).catch(e => setErr(e.message))
    api.me().then(m => setHearts(m.hearts)).catch(() => {})
  }, [section, scope, count])
  useEffect(() => {
    if (left == null || end || !qs) return
    if (left <= 0) { finish(right, answeredN.current || 1); return }
    const t = setTimeout(() => setLeft(x => x - 1), 1000)
    return () => clearTimeout(t)
  }, [left, end, qs])            // eslint-disable-line react-hooks/exhaustive-deps

  function finish(r, n) {
    api.kanjiFinish(section, scope, r, Math.max(n, 1)).then(setEnd).catch(e => setErr(e.message))
  }

  if (err) return <div className="empty">{err}<button className="btn" onClick={onDone}>{s.backHome}</button></div>
  if (!qs) return <div className="loading jp">{s.loading}</div>
  if (!qs.length) return <div className="empty">{s.emptyLearned}<button className="btn" onClick={onDone}>{s.backHome}</button></div>
  if (end) return (
    <div className="k-done">
      <Art id={end.pct >= 80 ? 'done' : 'notebook'} size={140} />
      <h2 className="it-title">{s.result(num(end.correct), num(end.total))}</h2>
      {end.test && <p><b>{end.test.passed ? s.testPassed : s.testNot}</b> {s.best(num(end.test.best))}</p>}
      {end.paw_earned > 0 && <p className="paw-earned"><Art id="icon_paw" size={20} /> {s.paw(num(end.paw_earned))}</p>}
      <button className="btn" onClick={onDone}>{s.backHome}</button>
    </div>
  )
  const outOfHearts = hearts && hearts.hearts <= 0
  const q = qs[i]
  const title = scope.startsWith('k:') ? scope.slice(2) : scope.startsWith('m') ? s.milestone(scope.slice(1))
    : `${s.sections[section]} · ${scope === 'learned' ? s.myKanji : scope}`
  return (
    <div>
      <Progress n={qs.length} at={i} label={title}
        right={<>{left != null && <span className="k-timer">{s.time(left)}</span>}{hearts && <HeartRow hearts={hearts.hearts} max={hearts.max} small />}</>} />
      {outOfHearts ? (
        <div className="empty">{s.noHearts}<button className="btn" onClick={() => finish(right, answeredN.current || 1)}>{s.continue}</button></div>
      ) : (
        <Question key={i} q={q} s={s} lang={lang}
          onAnswer={ok => {
            answeredN.current += 1
            if (ok) setRight(r => r + 1)
            api.kanjiAnswer(ok).then(r => setHearts(r.hearts)).catch(() => {})
          }}
          onNext={() => { if (i < qs.length - 1) setI(i + 1); else finish(right, qs.length) }} />
      )}
      <button className="btn-text k-open" onClick={() => onOpen(q.kanji)}>{q.kanji} →</button>
    </div>
  )
}
