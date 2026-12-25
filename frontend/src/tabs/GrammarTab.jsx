// The grammar course (backend/grammar.py): lessons of a few points each. A lesson shows every point,
// then asks one question about each; a missed one comes back at the end. A lesson with practice goes
// in three short screens per point instead (grammar/Page.jsx), and a lesson of a case compares its points in pairs (Compare.jsx). Finished points join the reviews.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { useSaved } from '../saved'
import { useT } from '../i18n'
import { useMe } from '../levels'
import { useBack, useFocus, useLeaveGuard, confirmLeave } from '../hooks/useTelegram'
import { visit } from '../visit'
import Icon from '../Icon'
import Loading from '../Loading'
import CatSprite from '../CatSprite'
import BigWin, { warmFireworks } from '../fx/BigWin'
import LoadError from '../LoadError'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import Jp from '../grammar/Jp'
import Point, { ExtraDot, PointRow } from '../grammar/Point'
import Page from '../grammar/Page'
import Compare from '../grammar/Compare'
import Case from '../grammar/Case'
import Novel from '../grammar/Novel'
import { forgetPlace } from '../grammar/place'
import Letter from '../grammar/Letter'
import { Deck } from '../grammar/Teach'
import { lessonAhead, openLesson } from '../grammar/ahead'
import { GS, titleOf } from '../grammar/strings'
import { shuffle } from '../kana/quiz'
import '../kanji/kanji.css'
import '../kana/kana.css'
import '../grammar/grammar.css'

const useS = () => { const { lang } = useT(); return [GS[lang] || GS.en, lang] }

function haptic(kind) {
  try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(kind) } catch { /* outside Telegram */ }
}

export default function GrammarTab({ onHome }) {
  const [s] = useS()
  const { reload } = useMe()
  const fromPath = useRef(visit.from !== 'learn' && visit.grammarStart)   // opened from today's path: back leads there
  const { data: o, err, load } = useSaved('/grammar', api.grammar, { current: true })
  const [lesson, setLesson] = useState(visit.grammarStart || null)
  useEffect(() => { if (!lesson) lessonAhead(o?.next) }, [lesson, o?.next])
  const last = useRef(null)                                // the lesson just left: a case shows its new clue
  const go = id => { if (id) last.current = id; setLesson(id); window.scrollTo(0, 0) }
  const toLessons = () => { last.current = lesson; go(null); load() }
  const leave = () => { if (fromPath.current) onHome(); else toLessons() }
  useBack(() => confirmLeave(leave), !!lesson)

  let body
  if (lesson) body = <Lesson key={lesson} id={lesson} onNext={go} onLeave={leave} onClue={toLessons} onSaved={() => reload?.()}
    leaveLabel={fromPath.current ? s.backToday : s.backHome} />
  else if (err) body = <LoadError message={err} onRetry={load} />
  else if (!o) body = <Loading className="loading jp" text={s.loading} />
  else body = <Course o={o} go={go} last={last.current} />
  return <div className="screen grammar-screen">{body}</div>
}

// ── The lessons, level by level: a letter or a case where the level has one (grammar/Letter.jsx, Case.jsx, Novel.jsx), else a list ───────────────────────────────────────────────
function Course({ o, go, last }) {
  const [s, lang] = useS()
  const { num } = useT()
  const nextLevel = o.levels.find(L => L.lessons.some(x => x.id === o.next))
  const [level, setLevel] = useState((o.levels.find(L => L.case && L.lessons.some(x => x.id === last)) || nextLevel || o.levels[0]).level)
  const [open, setOpen] = useState(null)                   // the lesson whose points are unfolded
  const cur = o.levels.find(L => L.level === level)
  const before = o.levels.find(L => L.level === cur.after)?.lessons     // the lessons that open this level
  const course = nextLevel || o.levels.findLast(L => L.lessons.some(x => x.best != null)) || o.levels[0]  // the card on top is about the next lesson, whatever level is shown below
  const done = course.lessons.filter(x => x.best != null).length
  const next = nextLevel?.lessons.find(x => x.id === o.next)
  const levels = o.levels.length > 1 && <div className="seg g-levels">
    {o.levels.map(L => <button key={L.level} aria-pressed={L.level === level} onClick={() => setLevel(L.level)}>
      {!L.open && <Icon name="lock" size={14} />} {L.level}</button>)}
  </div>
  if (cur.letter && cur.open) return <>{levels}<Letter key={level} level={cur} go={go} /></>
  const Story = cur.case?.look === 'novel' ? Novel : Case
  if (cur.case && cur.open) return <>{levels}<Story key={level} level={cur} go={go} /></>
  return (
    <div className="a-home">
      <section className="a-hero g-hero">
        <div className="a-hero-glyphs jp" lang="ja" aria-hidden="true"><span>文</span><span>法</span></div>
        <div className="a-hero-text">
          <p className="a-eyebrow">{s.title} · <span dir="ltr">{course.level}</span></p>
          <h1>{next ? titleOf(next, lang) : s.allDone}</h1>
          {(!next || !done) && <p>{next ? s.lede : s.allDoneSub}</p>}
        </div>
        <div className="a-hero-bar"><div className="progress"><div className="progress-fill" style={{ width: `${(100 * done) / course.lessons.length}%` }} /></div>
          <span>{s.progress(num(done), num(course.lessons.length))}</span></div>
        {next && <button className="btn a-go" onClick={() => go(next.id)}>{o.levels.some(L => L.lessons.some(x => x.best != null)) ? s.go : s.start}</button>}
      </section>

      {levels}
      {!cur.open && <p className="a-script-sub">{before ? s.lockedAfter(level, cur.after, num(before.filter(x => x.best != null).length), num(before.length)) : s.lockedLevel(level)}</p>}

      <ol className="a-path">
        {cur.lessons.map((L, i) => {
          const state = L.best != null ? 'done' : !cur.open ? 'locked' : L.id === o.next ? 'here' : 'open'
          const unfolded = open === L.id
          return (
            <Fragment key={L.id}>
            {L.extra && !cur.lessons[i - 1]?.extra && <li className="g-extra"><i className="g-dot" aria-hidden="true" />{s.extra}</li>}
            <li className={`a-node is-${state}`}>
              <button aria-expanded={unfolded} onClick={() => setOpen(unfolded ? null : L.id)}>
                <span className="a-node-dot" aria-hidden="true">{state === 'done' ? '✓' : num(i + 1)}</span>
                <span className="a-node-text">
                  <b>{titleOf(L, lang)}{L.extra && <ExtraDot />}</b>
                  <small>{s.points(num(L.points.length))}{L.best != null ? ` · ${s.best(num(L.best))}` : ''}</small>
                </span>
                <Icon name={state === 'locked' ? 'lock' : 'chev'} size={18} className={`step-chev g-chev ${unfolded ? 'is-open' : ''}`} />
              </button>
              {unfolded && <div className="g-unfold">
                <div className="g-rows">{L.points.map(p => <PointRow key={p.id} p={p} />)}</div>
                {cur.open && <button className="btn" onClick={() => go(L.id)}>{s.startLesson}</button>}
              </div>}
            </li>
            </Fragment>
          )
        })}
      </ol>
    </div>
  )
}

// ── One lesson: its points, the questions, the result ─────────────────────────
function Lesson({ id, onNext, onLeave, onClue, onSaved, leaveLabel }) {
  const [s, lang] = useS()
  const { num, ratio } = useT()
  const [L, setL] = useState(null)
  const [err, setErr] = useState(null)
  const [i, setI] = useState(0)
  const [deck, setDeck] = useState(false)                  // the point's sentences, after its rule
  const [phase, setPhase] = useState('learn')              // learn | quiz | saving | failed | done
  const [score, setScore] = useState(null)
  const [result, setResult] = useState(null)
  const [played, setPlayed] = useState(false)              // a played lesson is under way
  const load = () => { setErr(null); openLesson(id).then(setL).catch(e => setErr(e.message)) }
  useEffect(load, [id])  // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(warmFireworks, [])
  useEffect(() => { window.scrollTo(0, 0) }, [i, deck, phase])
  useFocus(phase === 'learn' || phase === 'quiz')
  useLeaveGuard((phase === 'learn' && (i > 0 || deck || played)) || phase === 'quiz', played ? s.leavePlayed : s.leave)

  function save(sc) {
    setScore(sc); setPhase('saving')
    api.grammarFinish(id, sc.right, sc.missed)
      .then(r => { forgetPlace(id); setResult(r); lessonAhead(r.next?.id); setPhase('done'); haptic('success'); onSaved() })
      .catch(() => setPhase('failed'))
  }
  if (err) return <><LoadError message={err} onRetry={load} /><p className="k-center"><button className="btn-text" onClick={onLeave}>{leaveLabel}</button></p></>
  if (!L || phase === 'saving') return <Loading className="loading jp" text={s.loading} />
  if (phase === 'failed') return <div className="empty"><CatSprite name="cable" size={120} />{s.saveFailed}
    <button className="btn" onClick={() => save(score)}>{s.retry}</button></div>
  if (phase === 'done') return (
    <div className="k-done">
      {/* fireworks only when at least half was right: the rest comes back in the reviews */}
      {result.correct * 2 >= result.total ? <><BigWin /><CatSprite name="dance" size={140} /></> : <CatSprite name="wave" size={140} />}
      <h2 className="it-title">{s.done}</h2>
      <p className="g-score">{s.score(num(result.correct), num(result.total))}</p>
      {result.opened && <p><b>{s.opened(result.opened)}</b></p>}
      {result.added > 0 && <p>{s.toDeck}</p>}
      <div className="g-rows">{L.points.map(p => <PointRow key={p.id} p={p} />)}</div>
      {result.next && !L.pairs && <button className="btn" onClick={() => onNext(result.next.id)}>{s.nextLesson}: {titleOf(result.next, lang)}</button>}
      <button className={result.next && !L.pairs ? 'btn-text' : 'btn'} onClick={L.pairs ? onClue : onLeave}>{L.pairs ? s.readClue : leaveLabel}</button>
    </div>
  )
  if (L.pairs) return <Compare id={id} look={L.look} pairs={L.pairs} points={L.points} onStarted={() => setPlayed(true)} onEnd={save} />
  if (L.paged) return <Page id={id} points={L.points} onStarted={() => setPlayed(true)} onEnd={save} />
  if (phase === 'quiz') return <Check points={L.points} onEnd={save} />

  const n = L.points.length, p = L.points[i]
  const graded = !!p.examples[0].source                    // they come one by one, from easy to hard
  const next = () => { setDeck(false); if (i < n - 1) setI(i + 1); else setPhase('quiz') }
  const nextLabel = i < n - 1 ? s.nextPoint : s.toQuiz
  return (
    <div className="k-lesson">
      <div className="k-lesson-top">
        <button className="icon-btn small k-back" onClick={() => (deck ? setDeck(false) : setI(i - 1))} disabled={i === 0 && !deck} aria-label={s.back}>
          <Icon name="chev" size={18} className="k-prev-ic" /></button>
        <div className="k-segs">{L.points.map((x, j) => <i key={x.id} className={j <= i ? 'on' : ''} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, n)}</span>
      </div>
      {i === 0 && !deck && <p className="k-eyebrow">{titleOf(L, lang)}</p>}
      <div key={`${i}${deck}`} className="k-stage">{deck ? <Deck items={p.examples} onDone={next} next={nextLabel} /> : <Point p={p} examples={!graded} />}</div>
      {!deck && <div className="k-actionbar">
        <button className="btn" onClick={() => (graded ? setDeck(true) : next())}>{graded ? s.seeExamples : nextLabel}</button>
      </div>}
    </div>
  )
}

const ask = p => {
  const q = p.questions[Math.floor(Math.random() * p.questions.length)]
  return { p, q, options: shuffle(q.options.map((segs, i) => ({ segs, ok: i === 0 }))) }      // the first one is right
}

// One question per point, in mixed order. onEnd({ right, missed }): how each went the first time
function Check({ points, onEnd }) {
  const [s] = useS()
  const { ratio } = useT()
  const first = useMemo(() => shuffle(points).map(ask), [points])
  const [qs, setQs] = useState(first)
  const [i, setI] = useState(0)
  const score = useRef({ right: [], missed: [] })
  const again = i >= first.length
  function answered(ok) {
    if (again) return
    score.current[ok ? 'right' : 'missed'].push(qs[i].p.id)
    if (!ok) setQs(list => [...list, ask(qs[i].p)])
  }
  return (
    <div>
      <div className="k-qbar">
        <span>{again ? s.again : s.check}</span>
        <div className="progress"><div className="progress-fill" style={{ width: `${(100 * i) / qs.length}%` }} /></div>
        <span>{ratio(i + 1, qs.length)}</span>
      </div>
      <Question key={i} {...qs[i]} again={again} onAnswer={answered} onNext={() => (i < qs.length - 1 ? setI(i + 1) : onEnd(score.current))} />
    </div>
  )
}

function Question({ p, q, options, again, onAnswer, onNext }) {
  const [s, lang] = useS()
  const [picked, setPicked] = useState(null)
  const answered = picked != null
  const correct = answered && options[picked].ok
  function pick(j) {
    if (answered) return
    setPicked(j); haptic(options[j].ok ? 'success' : 'error'); onAnswer(options[j].ok)
  }
  return (
    <div className="k-q">
      <p className="k-q-prompt">{s.fill}</p>
      <div className="k-q-sentence"><Jp segs={q.segs} blank={!answered} />
        <small className="g-tr" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{lang === 'fa' ? q.fa : q.en}</small></div>
      <div className="choices">
        {options.map((o, j) => (
          <QuizQuestionButton key={j} jp disabled={answered} text={<Jp segs={o.segs} />}
            state={!answered ? 'idle' : o.ok ? (j === picked ? 'correct' : 'reveal') : j === picked ? 'wrong' : 'idle'} onClick={() => pick(j)} />
        ))}
      </div>
      {answered && <div className={`feedback k-feedback ${correct ? 'is-ok' : 'is-no'}`} role="status">
        <b className={correct ? 'ok' : 'no'}>{correct ? s.right : s.wrong}</b>
        {!correct && !again && <span className="a-fb-again"> {s.comesBack}</span>}
        <div className="g-rows"><PointRow p={p} /></div>
        <button className="btn quiz-continue" onClick={onNext}>{s.next}</button>
      </div>}
    </div>
  )
}
