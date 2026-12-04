import { useState, useEffect, useRef } from 'react'
import { Example, LevelTag, wordSize, Fa } from '../levels'
import QuizQuestionButton from './QuizQuestionButton'

const JP_CHOICES = new Set(['reverse', 'reading', 'cloze'])
const ASK = {
  meaning: 'What does it mean?',
  persian: 'What does it mean in Persian?',
  reverse: 'Which word is it?',
  reading: 'How is it read?',
  cloze:   'Which word fills the blank?',
}

// The card's question, per quiz type. `w` (the full word) arrives with the answer.
function Prompt({ q, w }) {
  switch (q.mode) {
    case 'reverse':
      return (
        <>
          <div className="tango-meaning" style={{ fontSize: 22, marginTop: 22 }}>{q.english}</div>
          {q.hint && <div className="tango-hint">{q.hint}</div>}
          {w && <><div className="tango-word" style={{ fontSize: Math.min(40, wordSize(w.kanji)) }}>{w.kanji}</div>
            {w.reading && <div className="tango-reading">{w.reading}</div>}
            <Fa text={w.persian} className="tango-fa" /></>}
        </>
      )
    case 'reading':
      return (
        <>
          <div className="tango-word" style={{ fontSize: wordSize(q.kanji) }}>{q.kanji}</div>
          {w && <><div className="tango-meaning">{w.english}</div><Fa text={w.persian} className="tango-fa" /></>}
        </>
      )
    case 'cloze':
      return (
        <>
          <p className="example-jp" style={{ fontSize: 22, textAlign: 'center', marginTop: 20 }}>
            {w ? <Example text={w.example_jp} target={w.example_target} /> : q.sentence}
          </p>
          <p className="example-en" style={{ textAlign: 'center' }}>{q.example_en}</p>
          {w && <div className="tango-hint" style={{ marginTop: 8 }}>{w.kanji}{w.reading ? `（${w.reading}）` : ''}: {w.english}</div>}
          {w && <Fa text={w.persian} className="tango-fa" style={{ fontSize: 15 }} />}
        </>
      )
    default: // meaning, persian
      return (
        <>
          <div className="tango-word" style={{ fontSize: wordSize(q.kanji) }}>{q.kanji}</div>
          {q.reading && <div className="tango-reading">{q.reading}</div>}
          {w && <><div className="tango-meaning">{w.english}</div><Fa text={w.persian} className="tango-fa" /></>}
          {q.example_jp && (
            <>
              <hr className="tango-rule" />
              <p className="example-jp"><Example text={q.example_jp} target={q.example_target} /></p>
              {/* Translation only after answering, so it can't give the answer away */}
              {w?.example_en && <p className="example-en">{w.example_en}</p>}
            </>
          )}
        </>
      )
  }
}

// Countdown bar for timed quizzes
function Timer({ limit, running, onTimeout }) {
  const [left, setLeft] = useState(limit * 1000)
  const start = useRef(performance.now())
  useEffect(() => {
    if (!running) return
    let raf
    const tick = () => {
      const ms = Math.max(0, limit * 1000 - (performance.now() - start.current))
      setLeft(ms)
      if (ms <= 0) onTimeout()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [running])
  const low = left <= Math.min(5000, limit * 300)
  return (
    <>
      <div className={`timer ${low ? 'low' : ''}`} role="timer" aria-label={`${Math.ceil(left / 1000)} seconds left`}>
        <div style={{ transform: `scaleX(${left / (limit * 1000)})` }} />
      </div>
      <p className={`timer-text ${low ? 'low' : ''}`}>{running ? `${Math.ceil(left / 1000)} s` : ''}</p>
    </>
  )
}

/**
 * One question.
 *  - onAnswer(choice, {timed_out, ms}) → Promise<result>: sends the FIRST answer (that's what counts)
 *  - onNext(result): called when it's time to move on
 *  - retry: "let me try again": a wrong pick is crossed out and you choose again
 *  - question.time_limit: seconds for the first answer (0 = no limit)
 */
export default function QuizQuestion({ question, onAnswer, onNext, retry }) {
  const [result, setResult] = useState(null)
  const [tried,  setTried]  = useState([])
  const [picked, setPicked] = useState(null)
  const [solved, setSolved] = useState(false)
  const [busy,   setBusy]   = useState(false)
  const timer   = useRef(null)
  const started = useRef(performance.now())
  const limit = question.time_limit || 0
  useEffect(() => () => clearTimeout(timer.current), [])   // stopped mid-question: don't move on

  const whyOf = choice => result?.choices?.find(c => c.text === choice)?.why

  function finish(r, delay) {
    setSolved(true)
    timer.current = setTimeout(() => onNext(r), delay)
  }

  async function timeUp() {
    if (result || busy) return
    setBusy(true)
    try {
      const r = await onAnswer(null, { timed_out: true, ms: limit * 1000 })
      setResult(r); setPicked(null)
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('warning')
      finish(r, 3000)
    } catch { /* ignore */ }
    finally { setBusy(false) }
  }

  async function handleClick(choice) {
    if (solved || busy || tried.includes(choice)) return
    setPicked(choice)
    let r = result
    if (!r) {
      setBusy(true)
      const ms = Math.round(performance.now() - started.current)
      try { r = await onAnswer(choice, { ms }) } catch { setPicked(null); setBusy(false); return }
      setResult(r)
      setBusy(false)
    }
    const isRight = choice === r.answer
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(isRight ? 'success' : 'error')
    if (isRight || !retry) finish(r, isRight && !tried.length ? 1300 : 3500)
    else setTried(t => [...t, choice])
  }

  function stateOf(choice) {
    if (tried.includes(choice)) return choice === picked && !solved ? 'wrong' : 'tried'
    if (!solved) return 'idle'
    if (choice === result.answer) return choice === picked ? 'correct' : 'reveal'
    if (choice === picked) return 'wrong'
    return 'idle'
  }

  const ans = t => question.mode === 'persian' ? <Fa text={t} /> : t
  let feedback = null
  const lastWrong = !solved && tried.length ? tried[tried.length - 1] : (solved && !result.correct && picked !== result.answer ? picked : null)
  if (!solved && tried.length) feedback = <><b className="no">Not that one.</b> {whyOf(lastWrong)} Try again.</>
  else if (solved) {
    const w = result.word
    const detail = [w.reading, w.romaji].filter(Boolean).join(', ')
    if (result.timed_out) feedback = <><b className="no">Time's up.</b> The answer is {ans(result.answer)}: {w.kanji}{detail ? ` (${detail})` : ''}.</>
    else if (result.correct) feedback = <><b className="ok">Right.</b> {w.kanji}{detail ? ` (${detail})` : ''}</>
    else if (tried.length && picked === result.answer) feedback = <><b className="no">Got it on try {tried.length + 1}.</b> It still counts as a miss.</>
    else feedback = <><b className="no">The answer is {ans(result.answer)}.</b> {whyOf(lastWrong)}</>
  }

  return (
    <>
      <div className="tango">
        <div className="tango-meta"><span className="muted" style={{ fontSize: 12 }}>{question.topic_en}</span><LevelTag level={question.level} /></div>
        <Prompt q={question} w={solved ? result.word : null} />
      </div>
      {limit > 0 && <Timer limit={limit} running={!result} onTimeout={timeUp} />}

      <h2 className="group-title" style={{ marginTop: limit ? 4 : 0 }}>{ASK[question.mode]}</h2>
      <div className="group">
        {question.choices.map(c => (
          <QuizQuestionButton key={c} text={c} state={stateOf(c)} jp={JP_CHOICES.has(question.mode)} fa={question.mode === 'persian'}
            onClick={handleClick} disabled={solved || busy || tried.includes(c)} />
        ))}
      </div>
      {feedback && <p className="feedback" role="status">{feedback}</p>}
    </>
  )
}
