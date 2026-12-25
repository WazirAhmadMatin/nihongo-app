// The Japanese alphabet: hiragana and katakana for beginners. Short lessons (hear it, a memory hook,
// write it, a real word, a quick check), checkpoints, a final test for each script, and practice.
import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import { useSaved } from '../saved'
import { useT } from '../i18n'
import { useMe } from '../levels'
import { visit } from '../visit'
import { useFocus, useLeaveGuard, useBack, confirmLeave } from '../hooks/useTelegram'
import Icon from '../Icon'
import { useInkRise, useVoiceGlow } from '../fx/spark'
import BigWin, { warmFireworks } from '../fx/BigWin'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { StrokeAnimator, TracePad } from '../kanji/Strokes'
import { AS } from '../kana/strings'
import { idsOf, preload, sayItem, sayWord, stop, unlock, useKanaAudio, usePlaying } from '../kana/audio'
import { keyOf, lessonQuiz, lookQuiz, mixedQuiz, question, shuffle, wordSound } from '../kana/quiz'
import '../kanji/kanji.css'
import '../kana/kana.css'
import Loading from '../Loading'
import LoadError from '../LoadError'
import SaveFailed from '../SaveFailed'
import CatSprite from '../CatSprite'

const useS = () => { const { lang } = useT(); return [AS[lang] || AS.en, lang] }
const hexOf = ch => ch.codePointAt(0).toString(16).padStart(5, '0')

function haptic(kind) {
  const h = window.Telegram?.WebApp?.HapticFeedback
  try {
    if (kind === 'tick') h?.selectionChanged?.()
    else if (['success', 'warning', 'error'].includes(kind)) h?.notificationOccurred?.(kind)
    else h?.impactOccurred?.(kind || 'light')
  } catch { /* outside Telegram */ }
}

// A text in the user's language (the whole course follows the app's language)
function Text({ t }) {
  const [, lang] = useS()
  if (!t) return null
  return <p className="a-text" dir={lang === 'fa' ? 'rtl' : 'ltr'} lang={lang}>{t[lang] || t.en}</p>
}

function SoundBtn({ id, onClick, big = false, label }) {
  const playing = usePlaying(), wave = useVoiceGlow(!!playing && playing === id)
  return (
    <button ref={wave} type="button" className={`a-sound ${big ? 'is-big' : ''} ${playing && playing === id ? 'is-on' : ''}`}
      onClick={e => { e.stopPropagation(); onClick() }} aria-label={label}>
      <Icon name="sound" size={big ? 26 : 18} />
    </button>
  )
}

// a word with the kana it teaches marked
function Marked({ word, k }) {
  const i = k && word.indexOf(k)
  if (!k || i < 0) return <>{word}</>
  return <>{word.slice(0, i)}<mark>{k}</mark>{word.slice(i + k.length)}</>
}

export default function KanaTab({ onFinished }) {
  const [s] = useS()
  const { me, reload } = useMe()
  const { data: o, err, load } = useSaved('/kana', api.kana, { current: true })
  const [view, setView] = useState(() => (visit.kanaStart ? { name: 'lesson', id: visit.kanaStart } : { name: 'home' }))
  useKanaAudio()
  useEffect(() => () => stop(), [])
  // opening the course from the bot's "teach me" button (or a link) answers the first question
  useEffect(() => { if (me?.kana?.ask) api.kanaChoice('yes').then(() => { reload?.(); load() }).catch(() => {}) }, [me?.kana?.ask])  // eslint-disable-line react-hooks/exhaustive-deps

  const home = () => { setView({ name: 'home' }); load(); reload?.(); window.scrollTo(0, 0) }
  const go = v => { setView(v); window.scrollTo(0, 0) }
  // Back from a lesson, practice round or the chart: the course's front page (asking first mid-lesson)
  useBack(() => confirmLeave(home), view.name !== 'home')

  if (err && !o) return <LoadError message={err} onRetry={load} />
  if (!o) return <div className="screen"><Loading className="loading jp" text={s.loading} /></div>
  const byId = Object.fromEntries(o.lessons.map(L => [L.id, L]))
  let body
  if (view.name === 'lesson') body = <Lesson key={view.id + (view.round || 0)} o={o} L={byId[view.id]} onDone={home} onFinished={onFinished}
    onNext={id => go({ name: 'lesson', id })} onAgain={() => setView(v => ({ ...v, round: (v.round || 0) + 1 }))} />
  else if (view.name === 'practice') body = <Practice key={view.mode + (view.round || 0)} o={o} {...view} onDone={home}
    onAgain={() => setView(v => ({ ...v, round: (v.round || 0) + 1 }))} />
  else if (view.name === 'chart') body = <Chart o={o} onDone={home} />
  else body = <Home o={o} go={go} onChanged={() => { load(); reload?.() }} />
  return <div className="screen kana-screen">{body}</div>
}

// ── Home of the course ─────────────────────────────────────────────────────────
function Home({ o, go, onChanged }) {
  const [s, lang] = useS()
  const { num, pct: percent } = useT()
  const st = o.status
  const done = new Set(o.done), open = new Set(o.open)
  const next = o.lessons.find(L => !done.has(L.id) && open.has(L.id))
  useEffect(() => { if (next) preload(idsOf(next.items)) }, [next?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  const [script, setScript] = useState(() => (st.hira ? 'k' : 'h'))
  const [scope, setScope] = useState('all')
  const pct = Math.round(100 * st.done / st.total)
  const learned = o.learned.length
  return (
    <div className="a-home">
      <section className="a-hero">
        <div className="a-hero-glyphs jp" lang="ja" aria-hidden="true"><span>あ</span><span>ア</span></div>
        <div className="a-hero-text">
          <p className="a-eyebrow">{s.title}</p>
          <h1>{st.finished ? s.allDone : next ? next.title[lang] : s.title}</h1>
          {(st.finished || !st.done) && <p>{st.finished ? s.allDoneSub : s.lede}</p>}   {/* the intro only until the first lesson */}
        </div>
        <div className="a-hero-bar"><div className="progress"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
          <span>{s.progress(num(st.done), num(st.total))}</span></div>
        {next && <button className="btn a-go" onClick={() => { haptic('light'); go({ name: 'lesson', id: next.id }) }}>
          {st.done ? s.continue : s.start} · {s.kinds[next.kind]} {lessonNo(o, next, num)}</button>}
      </section>

      {st.first && <div className="a-first">
        <p>{s.firstBanner}</p>
        <button className="btn-text" onClick={() => api.kanaChoice('later').then(onChanged)}>{s.putOff}</button>
      </div>}

      <div className="seg a-scripts" role="tablist">
        {['h', 'k'].map(x => <button key={x} role="tab" aria-pressed={script === x} aria-selected={script === x} onClick={() => setScript(x)}>
          <span className="jp" lang="ja">{x === 'h' ? 'あ' : 'ア'}</span> {x === 'h' ? s.hira : s.kata}</button>)}
      </div>
      <p className="a-script-sub">{script === 'h' ? s.hiraSub : st.hira ? s.kataSub : s.kataLocked}</p>
      <ol className="a-path">
        {o.lessons.filter(L => L.script === script).map(L => {
          const isDone = done.has(L.id), isOpen = open.has(L.id)
          const state = isDone ? 'done' : L === next ? 'here' : isOpen ? 'open' : 'locked'
          const best = o.best[L.id]
          return (
            <li key={L.id} className={`a-node is-${state} a-kind-${L.kind}`}>
              <button disabled={!isOpen && !isDone} onClick={() => go({ name: 'lesson', id: L.id })}>
                <span className="a-node-dot" aria-hidden="true">{isDone ? '✓' : L.kind === 'test' ? '★' : L.kind === 'check' ? '◆' : lessonNo(o, L, num)}</span>
                <span className="a-node-text">
                  <b>{L.title[lang]}</b>
                  {/* "The K row: か き く け こ" already names its letters */}
                  <small className="jp" lang="ja">{L.items.length && !L.title[lang].includes(L.items[0].k) ? L.items.slice(0, 8).map(it => it.k).join(' ') : ''}
                    {L.kind === 'check' || L.kind === 'test' ? (best != null ? percent(best) : '') : ''}</small>
                </span>
                <Icon name={state === 'locked' ? 'lock' : 'chev'} size={state === 'locked' ? 16 : 18} className="step-chev" />
              </button>
            </li>
          )
        })}
      </ol>
      {!done.has(script === 'h' ? 'HT' : 'KT') && <button className="btn-text a-testout" onClick={() => go({ name: 'lesson', id: script === 'h' ? 'HT' : 'KT' })}>
        {s.testOut(script === 'h' ? s.hira : s.kata)}</button>}

      <h2 className="group-title">{s.practice}</h2>
      <p className="k-sub">{learned ? s.practiceSub : s.needLearned}</p>
      {learned > 0 && <div className="k-scope" role="radiogroup" aria-label={s.which}>
        {[['all', s.bothScripts], ['h', s.hira], ['k', s.kata]].map(([v, t]) => <button key={v} className={`chip ${scope === v ? 'is-on' : ''}`} onClick={() => setScope(v)}>{t}</button>)}
      </div>}
      <div className="k-practice a-practice">
        {/* before the first lesson only the chart can be used: the rest wait out of sight */}
        {(learned ? ['chart', 'mixed', 'listen', 'look', 'words', 'write', 'weak'] : ['chart']).map(p => {
          const off = p === 'chart' ? false : p === 'weak' ? !o.weak.length : !learned
          return (
            <button key={p} className={`k-ptile a-p-${p}`} disabled={off} onClick={() => go(p === 'chart' ? { name: 'chart' } : { name: 'practice', mode: p, scope })}>
              <span className="k-ptile-ic jp" lang="ja" aria-hidden="true">{{ chart: '表', mixed: '混', listen: '聞', look: '似', words: '語', write: '書', weak: '弱' }[p]}</span>
              <b>{s.prac[p][0]}</b><span>{p === 'weak' && !o.weak.length ? s.weakEmpty : s.prac[p][1]}</span>
            </button>
          )
        })}
      </div>
      <p className="k-note">{s.credit}</p>
    </div>
  )
}

// "Lesson 3": counted within its script, checkpoints and tests not counted
function lessonNo(o, L, num) {
  const list = o.lessons.filter(x => x.script === L.script && !['check', 'test'].includes(x.kind))
  const i = list.indexOf(L)
  return i >= 0 ? num(i + 1) : ''
}

// items of a set of lessons
const itemsOf = (o, ids) => o.lessons.filter(L => ids.includes(L.id)).flatMap(L => L.items)
const allItems = o => o.lessons.flatMap(L => L.items)

// ── A lesson ───────────────────────────────────────────────────────────────────
// learn: each kana as meet (sound, shape, hook, word) → write → a quick recall from the second kana on;
// other lessons: meet only. Then the quiz. All the lesson's sounds load before it starts.
function Lesson({ o, L, onDone, onNext, onAgain, onFinished }) {
  const [s, lang] = useS()
  const { num, ratio } = useT()
  const fa = lang === 'fa'
  const learnedItems = useMemo(() => allItems(o).filter(it => o.learned.includes(it.k)), [o])
  // wrong answers come from what the learner has seen; the whole course only when that is too little
  const pool = useMemo(() => {
    const seen = [...L.items, ...itemsOf(o, L.from || []), ...learnedItems].filter(it => !it.rare)
    return new Set(seen.map(it => it.r)).size >= 4 ? seen : [...seen, ...allItems(o).filter(it => !it.rare)]
  }, [o, L, learnedItems])
  const isTest = L.kind === 'check' || L.kind === 'test'
  const [phase, setPhase] = useState('cover')    // cover | learn | quiz | failed | done
  const [i, setI] = useState(0)
  const [step, setStep] = useState(0)
  const [result, setResult] = useState(null)
  const [loaded, setLoaded] = useState(0)        // share of the lesson's sounds ready
  const items = L.items
  const stepsOf = j => (L.kind === 'learn' ? ['meet', ...(items[j].write ? ['write'] : []), ...(j > 0 ? ['recall'] : [])] : ['meet'])
  const steps = stepsOf(i)
  useFocus(phase !== 'done')            // the cover too: the tab bar would lie over its Start button
  useLeaveGuard(phase === 'learn' || phase === 'failed', s.leaveLesson)
  useEffect(warmFireworks, [])
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }, [i, step, phase])
  const quizItems = isTest ? itemsOf(o, L.from) : items
  useEffect(() => {
    let live = true
    const t = setTimeout(() => live && setLoaded(1), 6000)          // never wait more than a few seconds
    preload(idsOf(isTest ? quizItems : [...items, ...pool]), p => live && setLoaded(l => Math.max(l, p)))
      .then(() => live && setLoaded(1))
    return () => { live = false; clearTimeout(t) }
  }, [L.id])            // eslint-disable-line react-hooks/exhaustive-deps
  const quiz = useMemo(() => {
    if (L.kind === 'check') return mixedQuiz(quizItems, pool, o.look_alike, 10, null, fa)
    if (L.kind === 'test') return mixedQuiz(quizItems, pool, o.look_alike, 20, null, fa)
    return lessonQuiz(L, pool, o.look_alike, fa)
  }, [o, L, pool, fa])  // eslint-disable-line react-hooks/exhaustive-deps

  function finish(r) {
    setResult(r)
    api.kanaFinish(L.id, r.correct, r.total, r.missed, r.right).then(x => {
      setResult({ ...x, ...r }); setPhase('done'); haptic(x.passed ? 'success' : 'warning')
      const after = o.lessons[o.lessons.indexOf(L) + 1]
      if (after) preload(idsOf(after.items))                          // the next lesson, quietly
    }).catch(() => setPhase('failed'))
  }
  function nextStep() {
    haptic('tick')
    if (step < steps.length - 1) { setStep(step + 1); return }
    if (i < items.length - 1) { setI(i + 1); setStep(0); return }
    setPhase('quiz')
  }
  function prevStep() {
    if (step > 0) setStep(step - 1)
    else if (i > 0) { setI(i - 1); setStep(0) }
  }

  if (phase === 'cover') {
    const ok = loaded >= 1
    return (
      <div className="a-cover">
        <p className="k-eyebrow">{s.kinds[L.kind]} {lessonNo(o, L, num)}</p>
        <h1 className="a-title">{L.title[lang]}</h1>
        {items.length > 0 && <div className="a-cover-row jp" lang="ja">
          {items.slice(0, 12).map((it, j) => <span key={it.k} style={{ '--d': `${j * 50}ms` }}>{it.k}</span>)}
        </div>}
        <section className="a-card a-intro"><Text t={L.intro} /></section>
        {!isTest && <ol className="k-cover-steps">
          {(L.kind === 'learn' ? s.coverSteps : s.coverMarks).map((t, j) => <li key={t} style={{ '--d': `${200 + j * 60}ms` }}><span>{num(j + 1)}</span>{t}</li>)}
        </ol>}
        <div className="k-actionbar">
          <button className={`btn a-start ${ok ? '' : 'is-loading'}`} disabled={!ok} style={{ '--p': `${Math.round(loaded * 100)}%` }}
            onClick={() => { unlock(); haptic('light'); setPhase(isTest ? 'quiz' : 'learn') }}>
            {ok ? s.start : s.loadingSounds(num(Math.round(loaded * 100)))}</button>
          <button className="btn-text k-later" onClick={onDone}>{s.backHome}</button>
        </div>
      </div>
    )
  }

  if (phase === 'failed') return <SaveFailed onRetry={() => finish(result)} />
  if (phase === 'done') return <Done L={L} r={result} o={o} onDone={onDone} onNext={onNext} onAgain={onAgain} onFinished={onFinished} />
  if (phase === 'quiz') return <QuizRun qs={quiz} title={isTest ? L.title[lang] : s.quiz} onEnd={finish} leave={isTest ? s.leaveTest : s.leaveLesson} />

  const it = items[i]
  const name = steps[step]
  return (
    <div className="k-lesson">
      <div className="k-lesson-top">
        <button className="icon-btn small k-back" onClick={prevStep} disabled={i === 0 && step === 0} aria-label={s.back}>
          <Icon name="chev" size={18} className="k-prev-ic" /></button>
        <div className="k-segs">{items.map((x, j) => <i key={x.k} className={j < i ? 'on' : j === i ? 'half' : ''}
          style={j === i ? { '--p': `${((step + 1) / steps.length) * 100}%` } : undefined} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, items.length)}</span>
      </div>
      <div key={`${i}-${step}`} className="k-stage">
        {name === 'meet' && <Meet it={it} L={L} onNext={nextStep} />}
        {name === 'write' && <Write it={it} onNext={nextStep} />}
        {name === 'recall' && <Recall items={items.slice(0, i + 1)} at={i} pool={pool} look={o.look_alike} onNext={nextStep} />}
      </div>
    </div>
  )
}

// The first look: hear it, see it big, its sound, the memory hook, a real word
function Meet({ it, L, onNext }) {
  const [s, lang] = useS()
  const fa = lang === 'fa'
  useEffect(() => { const t = setTimeout(() => sayItem(it), 250); return () => clearTimeout(t) }, [it])
  const marks = L.kind === 'marks' || (it.base && !it.hook)
  const risen = useInkRise(it.k)
  return (
    <section className="a-meet">
      <button ref={risen} className="a-glyph jp" lang="ja" onClick={() => sayItem(it)} aria-label={s.listen}>
        {marks && it.base ? <span className="a-glyph-sum"><span className="a-base">{it.base}</span><span className="a-plus">+</span><span className="a-mark">{it.mark}</span><span className="a-plus">=</span>{it.k}</span> : it.k}
      </button>
      <div className="a-sounds">
        <Sound it={it} big />
        <SoundBtn id={it.snd || it.wsnd} big onClick={() => sayItem(it)} label={s.listen} />
      </div>
      {(it.hook || it.note) && <section className="a-card">
        {it.hook && <><h3>{s.hook}</h3><Text t={it.hook} /></>}
        {it.note && <div className="a-note"><h3>{s.note}</h3><Text t={it.note} /></div>}
      </section>}
      <WordCard it={it} />
      {fa && it.r && !it.r.startsWith('(') && <p className="a-roma-hint" dir="rtl">{s.inLatin} <span dir="ltr">{it.r}</span></p>}
      <div className="k-actionbar"><button className="btn" onClick={onNext}>{s.next}</button></div>
    </section>
  )
}

// A sound as the learner reads best: Persian letters for Persian, Latin letters for English
function Sound({ it, big = false }) {
  const [, lang] = useS()
  if (lang === 'fa' && it.fa) return <span className={`a-fa ${big ? 'is-big' : ''}`} lang="fa" dir="rtl">{it.fa}</span>
  if (it.r.startsWith('(')) return null
  return <span className={`a-roma ${big ? 'is-big' : ''}`} dir="ltr">{it.r}</span>
}

function WordCard({ it }) {
  const [s, lang] = useS()
  if (it.rare) return null
  const fa = lang === 'fa'
  return (
    <div className="a-word" role="button" tabIndex={0} onClick={() => sayWord(it)}
      onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && sayWord(it)}>
      <span className="a-emoji" aria-hidden="true">{it.emoji}</span>
      <span className="a-word-main">
        <b className="jp" lang="ja"><Marked word={it.word.w} k={it.k} /></b>
        <small dir={fa ? 'rtl' : 'ltr'} lang={fa ? 'fa' : undefined}>{fa ? it.word.fr : it.word.r}</small>
      </span>
      <span className="a-word-mean" dir={fa ? 'rtl' : 'ltr'}>{it.word[lang]}</span>
      <SoundBtn id={it.wsnd} onClick={() => sayWord(it)} label={s.listen} />
    </div>
  )
}

function Write({ it, onNext }) {
  const [s] = useS()
  const [stage, setStage] = useState('watch')        // watch → trace → memory → done
  const hex = hexOf(it.k)
  const L = { again: s.again, pad: s.pad, giveUp: s.giveUp }
  return (
    <section className="k-block a-write">
      <h3 className="group-title">{stage === 'watch' ? s.watch : stage === 'trace' ? s.trace : stage === 'memory' ? s.fromMemory : s.written}</h3>
      <div className="a-write-steps" aria-hidden="true">{['watch', 'trace', 'memory'].map((x, j) =>
        <i key={x} className={['watch', 'trace', 'memory', 'done'].indexOf(stage) >= j ? 'on' : ''} />)}</div>
      <div className="k-stroke-row">
        {stage === 'watch' && <StrokeAnimator hex={hex} size={220} labels={s.anim} />}
        {stage === 'trace' && <TracePad key="t" hex={hex} mode="outline" size={250} labels={L} onDone={() => setStage('memory')} />}
        {stage === 'memory' && <TracePad key="m" hex={hex} mode="memory" size={250} labels={L} onDone={() => { haptic('success'); setStage('done') }} />}
        {stage === 'done' && <div className="k-written jp" lang="ja">{it.k}</div>}
      </div>
      <div className="k-actionbar">
        {stage === 'watch' && <button className="btn" onClick={() => setStage('trace')}>{s.trace}</button>}
        {stage === 'done' ? <button className="btn" onClick={onNext}>{s.next}</button>
          : <button className="btn-plain" onClick={onNext}>{s.skip}</button>}
      </div>
    </section>
  )
}

// A quick recall in the middle of a lesson: hear one of the kana so far (most often an earlier one), pick it
function Recall({ items, at, pool, look, onNext }) {
  const [s, lang] = useS()
  const q = useMemo(() => {
    const earlier = items.slice(0, at)
    const it = earlier.length && Math.random() < 0.75 ? earlier[Math.floor(Math.random() * earlier.length)] : items[at]
    const kinds = it.snd ? ['listen', 'read'] : ['word']
    return question(kinds[Math.floor(Math.random() * kinds.length)], it, [...items, ...pool], look, lang === 'fa')
  }, [])                // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <p className="k-eyebrow">{s.quickCheck}</p>
      <Question q={q} onAnswer={() => {}} onNext={onNext} again />
    </section>
  )
}

// ── Questions ──────────────────────────────────────────────────────────────────
// A run of questions; a missed one comes back once at the end. onEnd({ correct, total, missed, right })
function QuizRun({ qs: first, title, onEnd, leave, none }) {
  const [s] = useS()
  const { num, ratio } = useT()
  const [qs, setQs] = useState(first)
  const [i, setI] = useState(0)
  const score = useRef({ correct: 0, total: first.length, missed: [], right: [] })
  const retried = useRef(new Set())
  useFocus(true)
  useLeaveGuard(qs.length > 0, leave || s.leavePractice)
  if (!qs.length) return <div className="empty"><CatSprite name="lazy" size={120} />{none || s.weakEmpty}<button className="btn" onClick={() => onEnd({ correct: 0, total: 0, missed: [], right: [] })}>{s.backHome}</button></div>
  const q = qs[i]
  function answered(ok) {
    const sc = score.current
    const again = i >= first.length                       // a second go: practice only
    if (!again) {
      if (ok) { sc.correct += 1; sc.right.push(q.item.k) } else sc.missed.push(q.item.k)
    }
    if (!ok && !again && !retried.current.has(i)) {
      retried.current.add(i)
      setQs(list => [...list, { ...q, choices: q.choices && shuffle(q.choices), answer: undefined }])
    }
  }
  function next() {
    if (i < qs.length - 1) setI(i + 1)
    else onEnd({ ...score.current })
  }
  return (
    <div>
      <div className="k-qbar">
        <span>{i >= first.length ? s.tryAgain : title}</span>
        <div className="progress"><div className="progress-fill" style={{ width: `${100 * i / qs.length}%` }} /></div>
        <span>{ratio(i + 1, qs.length)}</span>
      </div>
      <Question key={i} q={q} onAnswer={answered} onNext={next} again={i >= first.length} />
    </div>
  )
}

function Question({ q, onAnswer, onNext, again }) {
  const [s, lang] = useS()
  const fa = lang === 'fa'
  const it = q.item
  const answer = q.answer ?? q.choices?.indexOf(keyOf(q, fa))
  const [picked, setPicked] = useState(null)
  const [wrote, setWrote] = useState(null)
  const answered = picked != null || wrote != null
  const correct = picked != null ? picked === answer : wrote?.passed
  const isWord = q.type === 'word' || q.type === 'long'
  useEffect(() => {
    if (q.type === 'listen') { const t = setTimeout(() => sayItem(it), 250); return () => clearTimeout(t) }
  }, [q, it])
  // a right answer moves on by itself; a wrong one waits for the learner
  useEffect(() => {
    if (!answered || !correct) return
    const t = setTimeout(onNext, isWord ? 1300 : 850)
    return () => clearTimeout(t)
  }, [answered, correct])   // eslint-disable-line react-hooks/exhaustive-deps

  function pick(j) {
    if (answered) return
    setPicked(j)
    const ok = j === answer
    haptic(ok ? 'success' : 'error')
    onAnswer(ok)
    if (q.type !== 'listen') (isWord ? sayWord(it) : sayItem(it))
  }
  const jpChoices = ['listen', 'find', 'look'].includes(q.type)
  const faChoices = fa && !jpChoices
  return (
    <div className="k-q a-q">
      <p className="k-q-prompt">{s.q[q.type]}</p>
      {q.type === 'read' && <div className="k-q-big jp" lang="ja">{it.k}</div>}
      {(q.type === 'look' || q.type === 'write') && <div className="a-q-sound"><Sound it={it} />
        <SoundBtn id={it.snd} onClick={() => sayItem(it)} label={s.replay} /></div>}
      {q.type === 'listen' && <button className="a-listen" onClick={() => sayItem(it)}><Icon name="sound" size={40} /><span>{s.replay}</span></button>}
      {q.type === 'find' && <div className="a-q-sound is-big"><Sound it={it} big /></div>}
      {isWord && <div className="a-q-word">
        <span className="a-emoji" aria-hidden="true">{answered ? it.emoji : ''}</span>
        <b className="jp" lang="ja">{it.word.w}</b></div>}

      {q.type === 'write' ? (
        <div className="k-q-write">
          {!wrote && <TracePad hex={hexOf(it.k)} mode="memory" size={240} labels={{ again: s.again, pad: s.pad, giveUp: s.giveUp }}
            onDone={r => { setWrote(r); haptic(r.passed ? 'success' : 'error'); onAnswer(r.passed) }} />}
          {wrote && (wrote.passed ? <div className="k-q-big jp" lang="ja">{it.k}</div> : <StrokeAnimator hex={hexOf(it.k)} size={180} labels={s.anim} />)}
        </div>
      ) : (
        <div className={`choices k-choices-in ${jpChoices ? 'a-choices-jp' : faChoices ? 'a-choices-fa' : 'a-choices-roma'}`}>
          {q.choices.map((c, j) => (
            <QuizQuestionButton key={j} text={c} jp={jpChoices} fa={faChoices} disabled={answered}
              state={!answered ? 'idle' : j === answer ? (j === picked ? 'correct' : 'reveal') : j === picked ? 'wrong' : 'idle'}
              onClick={() => pick(j)} />
          ))}
        </div>
      )}

      {answered && (
        <div className={`feedback k-feedback ${correct ? 'is-ok' : 'is-no'}`} role="status">
          <b className={correct ? 'ok' : 'no'}>{correct ? s.right : s.wrong}</b>{' '}
          <span className="a-fb">
            <span className="jp" lang="ja">{isWord ? it.word.w : it.k}</span>
            {' = '}{isWord ? <span dir="auto">{wordSound(it, fa)}</span> : <Sound it={it} />}
            {isWord && <> · <span dir="auto">{it.word[lang]}</span></>}
          </span>
          {!correct && it.hook && !isWord && <div className="k-fb-story" dir="auto">{it.hook[lang]}</div>}
          {!correct && !again && <div className="a-fb-again">{s.comesBack}</div>}
          {!correct && <button className="btn quiz-continue" onClick={onNext}>{s.next}</button>}
        </div>
      )}
    </div>
  )
}

// ── The end of a lesson ────────────────────────────────────────────────────────
function Done({ L, r, o, onDone, onNext, onAgain, onFinished }) {
  const [s, lang] = useS()
  const { num } = useT()
  const passed = r.passed
  const after = o.lessons[o.lessons.indexOf(L) + 1]
  const nextOpen = passed && after && (after.script === L.script || L.id === 'HT')
  // both final tests passed: the rest of the app is open now, so the next step is words
  const finishedAll = passed && onFinished && ((L.id === 'KT' && o.done.includes('HT')) || (L.id === 'HT' && o.done.includes('KT')))
  return (
    <div className="k-done a-done">
      {passed && <BigWin />}
      <CatSprite name={passed ? 'dance' : 'oops'} once={!passed} size={140} />
      <h2 className="it-title">{passed ? (L.kind === 'test' ? s.testDone : L.kind === 'check' ? s.checkDone : s.done) : s.notYet}</h2>
      {r.total > 0 && <p className="k-done-score">{s.score(num(r.correct), num(r.total))}</p>}
      {!passed && <p>{s.notYetSub(num(L.kind === 'check' || L.kind === 'test' ? o.pass : o.learn_pass))}</p>}
      {passed && L.items.length > 0 && <>
        <p className="k-eyebrow">{s.learnedNow}</p>
        <div className="a-recap jp" lang="ja">{L.items.map(it => <button key={it.k} onClick={() => sayItem(it)}>{it.k}<small><Sound it={it} /></small></button>)}</div>
      </>}
      {finishedAll ? <button className="btn" onClick={onFinished}>{s.startWords}</button>
        : passed && nextOpen && <button className="btn" onClick={() => onNext(after.id)}>{s.nextLesson}: {after.title[lang]}</button>}
      {!passed && <button className="btn" onClick={onAgain}>{s.tryAgain}</button>}
      <button className={finishedAll || (passed && nextOpen) || !passed ? 'btn-text' : 'btn'} onClick={onDone}>{s.backHome}</button>
    </div>
  )
}

// ── Practice: no hearts, any learned kana ──────────────────────────────────────
function Practice({ o, mode, scope, onDone, onAgain }) {
  const [s, lang] = useS()
  const fa = lang === 'fa'
  const { num } = useT()
  const [end, setEnd] = useState(null)
  const qs = useMemo(() => {
    const all = allItems(o)
    let items = all.filter(it => o.learned.includes(it.k) && (scope === 'all' || (scope === 'k') === /[゠-ヿ]/.test(it.k)))
    if (!items.length) items = all.filter(it => o.learned.includes(it.k))
    const pool = all.filter(it => !it.rare)
    if (mode === 'weak') return mixedQuiz(all.filter(it => o.weak.includes(it.k)), pool, o.look_alike, 10, null, fa)
    if (mode === 'look') return lookQuiz(items, o.look_alike, 10)
    if (mode === 'listen') return mixedQuiz(items, items.length >= 4 ? items : pool, o.look_alike, 10, 'listen', fa)
    if (mode === 'words') return mixedQuiz(items, pool, o.look_alike, 10, 'word', fa)
    if (mode === 'write') return mixedQuiz(items.filter(it => it.write), pool, o.look_alike, 6, 'write', fa)
    return mixedQuiz(items, pool, o.look_alike, 12, null, fa)
  }, [o, mode, scope, fa])
  if (end) return (
    <div className="k-done">
      {end.correct >= end.total * 0.8 ? <CatSprite name="dance" size={130} /> : <CatSprite name="oops" once size={130} />}
      <h2 className="it-title">{s.practiceDone}</h2>
      <p>{s.score(num(end.correct), num(end.total))}</p>
      <button className="btn" onClick={onAgain}>{s.moreRound}</button>
      <button className="btn-text" onClick={onDone}>{s.backHome}</button>
    </div>
  )
  return <QuizRun qs={qs} title={s.prac[mode][0]} none={mode === 'weak' ? s.weakEmpty : s.pracEmpty} onEnd={r => {
    if (!r.total) return onDone()
    setEnd(r)
    api.kanaFinish('practice', r.correct, r.total, r.missed, r.right).catch(() => {})
  }} />
}

// ── The chart: every kana in its row, tap to hear ──────────────────────────────
const ROWS = ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'や・ゆ・よ', 'らりるれろ', 'わ・・・を', 'ん']
const MARK_ROWS = ['がぎぐげご', 'ざじずぜぞ', 'だぢづでど', 'ばびぶべぼ', 'ぱぴぷぺぽ']
const kata = s => [...s].map(c => (c >= 'ぁ' && c <= 'ゖ' ? String.fromCharCode(c.charCodeAt(0) + 0x60) : c)).join('')

function Chart({ o, onDone }) {
  const [s] = useS()
  const [script, setScript] = useState('h')
  const [part, setPart] = useState('basic')
  const byK = useMemo(() => Object.fromEntries(allItems(o).map(it => [it.k, it])), [o])
  const combos = useMemo(() => o.lessons.filter(L => L.kind === 'combo' && L.script === script).flatMap(L => L.items).filter(it => it.snd), [o, script])
  const rows = (part === 'basic' ? ROWS : MARK_ROWS).map(r => (script === 'k' ? kata(r) : r))
  const playing = usePlaying()
  const learned = new Set(o.learned)
  const cell = (c, j) => {
    const it = byK[c]
    if (!it) return <span key={j} className="a-cell is-empty" />
    return <button key={j} className={`a-cell ${learned.has(c) ? 'is-learned' : ''} ${playing === it.snd ? 'is-on' : ''}`}
      onClick={() => { sayItem(it); haptic('tick') }}>
      <span className="jp" lang="ja">{c}</span><small><Sound it={it} /></small></button>
  }
  return (
    <div className="a-chart">
      <div className="seg a-scripts" role="tablist">
        {['h', 'k'].map(x => <button key={x} aria-pressed={script === x} onClick={() => setScript(x)}>{x === 'h' ? s.hira : s.kata}</button>)}
      </div>
      <div className="k-scope">
        {[['basic', s.chartBasic], ['marks', s.chartMarks], ['combo', s.chartCombo]].map(([v, t]) =>
          <button key={v} className={`chip ${part === v ? 'is-on' : ''}`} onClick={() => setPart(v)}>{t}</button>)}
      </div>
      {part === 'combo'
        ? <div className="a-grid a-grid-combo">{combos.map((it, j) => cell(it.k, j))}</div>
        : <div className="a-grid">{rows.map(r => [...r].map((c, j) => cell(c, `${r}${j}`)))}</div>}
      <button className="btn-text" onClick={onDone}>{s.backHome}</button>
    </div>
  )
}
