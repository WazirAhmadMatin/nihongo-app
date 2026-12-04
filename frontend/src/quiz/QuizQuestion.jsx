import { useState, useEffect, useRef } from 'react'
import { Example, LevelTag, wordSize } from '../levels'
import { useT, meaningOf, exampleOf } from '../i18n'
import QuizQuestionButton from './QuizQuestionButton'
import { music } from '../music'

const JP_CHOICES = new Set(['reverse', 'reading', 'cloze'])

// The card's question, per quiz type. `w` (the full word) arrives with the answer.
function Prompt({ q, w }) {
  const { lang } = useT()
  const meaning = w && <div className="tango-meaning">{meaningOf(w, lang)}</div>
  switch (q.mode) {
    case 'reverse':
      return (
        <>
          <div className="tango-meaning" style={{ fontSize: 22, marginTop: 22 }}>{q.meaning}</div>
          {q.hint && <div className="tango-hint">{q.hint}</div>}
          {w && <><div className="tango-word jp" style={{ fontSize: Math.min(40, wordSize(w.kanji)) }}>{w.kanji}</div>
            {w.reading && <div className="tango-reading">{w.reading}</div>}</>}
        </>
      )
    case 'reading':
      return (
        <>
          <div className="tango-word" style={{ fontSize: wordSize(q.kanji) }}>{q.kanji}</div>
          {meaning}
        </>
      )
    case 'cloze':
      return (
        <>
          <p className="example-jp" dir="ltr" style={{ fontSize: 22, textAlign: 'center', marginTop: 20 }}>
            {w ? <Example text={w.example_jp} target={w.example_target} /> : q.sentence}
          </p>
          <p className="example-en" dir="auto" style={{ textAlign: 'center' }}>{q.example_tr}</p>
          {w && <div className="tango-hint" style={{ marginTop: 8 }}>
            <span className="jp" dir="ltr">{w.kanji}{w.reading ? `（${w.reading}）` : ''}</span>: {meaningOf(w, lang)}</div>}
        </>
      )
    default: // meaning
      return (
        <>
          <div className="tango-word" style={{ fontSize: wordSize(q.kanji) }}>{q.kanji}</div>
          {q.reading && <div className="tango-reading">{q.reading}</div>}
          {meaning}
          {q.example_jp && (
            <>
              <hr className="tango-rule" />
              <p className="example-jp" dir="ltr"><Example text={q.example_jp} target={q.example_target} /></p>
              {/* Translation only after answering, so it can't give the answer away */}
              {w && exampleOf(w, lang) && <p className="example-en" dir="auto">{exampleOf(w, lang)}</p>}
            </>
          )}
        </>
      )
  }
}

// Countdown bar for timed quizzes
function Timer({ limit, running, onTimeout }) {
  const { t } = useT()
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
  // the music ticks faster while time is nearly out
  useEffect(() => { music.setUrgent(running && low) }, [running, low])
  useEffect(() => () => music.setUrgent(false), [])
  return (
    <>
      <div className={`timer ${low ? 'low' : ''}`} role="timer" aria-label={t('secondsLeft', Math.ceil(left / 1000))}>
        <div style={{ transform: `scaleX(${left / (limit * 1000)})` }} />
      </div>
      <p className={`timer-text ${low ? 'low' : ''}`}>{running ? t('secs', Math.ceil(left / 1000)) : ''}</p>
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
  const { t, lang, fa } = useT()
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

  const ans = a => <bdi className={JP_CHOICES.has(question.mode) ? 'jp' : ''}>{a}</bdi>
  const wordLabel = w => <bdi className="jp">{w.kanji}{[w.reading, fa ? '' : w.romaji].filter(Boolean).length ? ` (${[w.reading, fa ? '' : w.romaji].filter(Boolean).join(', ')})` : ''}</bdi>
  let feedback = null
  const lastWrong = !solved && tried.length ? tried[tried.length - 1] : (solved && !result.correct && picked !== result.answer ? picked : null)
  if (!solved && tried.length) feedback = <><b className="no">{t('notThat')}</b> {whyOf(lastWrong)} {t('again')}</>
  else if (solved) {
    const w = result.word
    if (result.timed_out) feedback = <><b className="no">{t('timesUp')}</b> {t('answerIs')} {ans(result.answer)}: {wordLabel(w)}.</>
    else if (result.correct) feedback = <><b className="ok">{t('right')}</b> {wordLabel(w)}</>
    else if (tried.length && picked === result.answer) feedback = <><b className="no">{t('gotItOnTry', tried.length + 1)}</b> {t('stillMiss')}</>
    else feedback = <><b className="no">{t('answerIs')} {ans(result.answer)}.</b> {whyOf(lastWrong)}</>
  }

  return (
    <>
      <div className="tango">
        <div className="tango-meta"><span className="muted" style={{ fontSize: 12 }}>{fa ? question.topic_ja : question.topic_en}</span><LevelTag level={question.level} /></div>
        <Prompt q={question} w={solved ? result.word : null} />
      </div>
      {limit > 0 && <Timer limit={limit} running={!result} onTimeout={timeUp} />}

      <h2 className="group-title" style={{ marginTop: limit ? 4 : 0 }}>{t(`ask.${question.mode}`)}</h2>
      <div className="choices">
        {question.choices.map(c => (
          <QuizQuestionButton key={c} text={c} state={stateOf(c)} jp={JP_CHOICES.has(question.mode)} fa={fa && question.mode === 'meaning'}
            onClick={handleClick} disabled={solved || busy || tried.includes(c)} />
        ))}
      </div>
      {feedback && <p className={`feedback ${solved && result.correct ? 'is-ok' : 'is-no'}`} role="status">{feedback}</p>}
    </>
  )
}
