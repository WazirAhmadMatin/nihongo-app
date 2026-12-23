import CatSprite from '../CatSprite'
import { useState, useEffect, useRef } from 'react'
import { Example, LevelTag, wordSize, useRomaji } from '../levels'
import { useT, meaningOf, exampleOf, topicOf, textDir } from '../i18n'
import QuizQuestionButton from './QuizQuestionButton'
import { music } from '../music'
import { api } from '../api'
import Jp from '../grammar/Jp'
import { wordLink } from '../lookup'
import Icon from '../Icon'
import '../grammar/grammar.css'

// Is the AI cat on? Asked once per app session; without it the "Why?" button stays hidden.
let aiStatus = null
const aiOn = () => (aiStatus ||= api.tutorStatus().then(r => !!r?.on).catch(() => false))

// "Why? Ask the cat" after a wrong answer: a short AI explanation (cached for everyone on the server).
function AskWhy({ question, picked }) {
  const { t } = useT()
  const [on, setOn] = useState(false)
  const [state, setState] = useState('idle')        // idle | busy | done | none
  const [text, setText] = useState('')
  useEffect(() => { let live = true; aiOn().then(v => live && setOn(v)); return () => { live = false } }, [])
  if (!on) return null
  async function ask() {
    setState('busy')
    try {
      const r = await api.quizExplain({ word_id: question.id, mode: question.mode, picked })
      if (r?.text) { setText(r.text); setState('done') } else setState('none')
    } catch { setState('none') }
  }
  if (state === 'idle') return <button className="btn-text quiz-why" onClick={ask}>{t('whyBtn')}</button>
  if (state === 'busy') return <p className="quiz-why-text is-busy" role="status">{t('whyThinking')}</p>
  const say = state === 'done' ? text : t('whyNone')
  return <p className="quiz-why-text" dir={textDir(say)} role="status">{say}</p>
}

const JP_CHOICES = new Set(['reverse', 'reading', 'cloze', 'grammar'])

// After a grammar question: the point and its meaning; tap it for its page
function GrammarFound({ w }) {
  const { t, lang } = useT()
  return (
    <div className="quiz-g-found">
      <b className="jp" lang="ja" dir="ltr">{w.kanji}</b>
      <span dir="auto">{meaningOf(w, lang)}</span>
      <button type="button" className="word-voice is-pill" {...wordLink(w)}><Icon name="book" size={18} /><span>{t('moreBtn')}</span></button>
    </div>
  )
}

// The card's question, per quiz type. `w` (the full word) arrives with the answer.
function Prompt({ q, w }) {
  const { lang } = useT()
  const ro = useRomaji(q.level) ? (q.roma || {}) : null          // N5 rōmaji, if turned on
  const R = ({ text }) => ro && text ? <span className="roma">{text}</span> : null
  const meaning = w && <div className="tango-meaning">{meaningOf(w, lang)}</div>
  switch (q.mode) {
    case 'reverse':
      return (
        <>
          <div className="tango-meaning" style={{ fontSize: 22, marginTop: 22 }}>{q.meaning}</div>
          {q.hint && <div className="tango-hint">{q.hint}</div>}
          {w && <><div className="tango-word jp" style={{ fontSize: wordSize(w.kanji, 40) }}>{w.kanji}</div>
            {w.reading && <div className="tango-reading">{w.reading}<R text={w.romaji} /></div>}</>}
        </>
      )
    case 'reading':
      return (
        <>
          <div className="tango-word" style={{ fontSize: wordSize(q.kanji) }}>{q.kanji}</div>
          {w && <div className="tango-reading">{w.reading}<R text={w.romaji} /></div>}
          {meaning}
        </>
      )
    case 'cloze':
      return (
        <>
          <p className="example-jp" dir="ltr" style={{ fontSize: 22, textAlign: 'center', marginTop: 20 }}>
            {w ? <Example text={w.example_jp} target={w.example_target} /> : q.sentence}
            <R text={w ? w.example_romaji : ro?.sentence && [ro.sentence[0], '＿＿', ro.sentence[1]].filter(Boolean).join(' ')} />
          </p>
          <p className="example-en" dir="auto" style={{ textAlign: 'center' }}>{q.example_tr}</p>
          {w && <div className="tango-hint" style={{ marginTop: 8 }}>
            <span className="jp" dir="ltr">{w.kanji}{w.reading ? `（${w.reading}）` : ''}</span>: {meaningOf(w, lang)}</div>}
        </>
      )
    case 'grammar':          // a sentence with the grammar left out; filled in after the answer
      return (
        <>
          <p className="quiz-g-line"><Jp segs={q.segs} blank={!w} /></p>
          <p className="example-en" dir="auto" style={{ textAlign: 'center' }}>{q.example_tr}</p>
          {w && <GrammarFound w={w} />}
        </>
      )
    case 'grammar_meaning':  // the pattern, in a sentence
      return (
        <>
          <div className="tango-word" lang="ja" dir="ltr" style={{ fontSize: wordSize(q.kanji, 40) }}>{q.kanji}</div>
          <hr className="tango-rule" />
          <p className="quiz-g-line"><Jp segs={q.segs} /></p>
          {w && <p className="example-en" dir="auto" style={{ textAlign: 'center' }}>{q.after_tr}</p>}
          {w && <GrammarFound w={w} />}
        </>
      )
    default: // meaning
      return (
        <>
          <div className="tango-word" style={{ fontSize: wordSize(q.kanji) }}>{q.kanji}</div>
          {q.reading && <div className="tango-reading">{q.reading}</div>}
          <R text={ro?.word} />
          {meaning}
          {q.example_jp && (
            <>
              <hr className="tango-rule" />
              <p className="example-jp" dir="ltr"><Example text={q.example_jp} target={q.example_target} /><R text={ro?.example} /></p>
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
 *  - onNext(): time to move on
 *  - retry: "let me try again": a wrong pick is crossed out and you choose again
 *  - question.time_limit: seconds for the first answer (0 = no limit)
 */
const RIGHT_MS = 1000   // how long a right answer stays green before the next question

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
  const roma = useRomaji(question.level)
  useEffect(() => () => clearTimeout(timer.current), [])   // stopped mid-question: don't move on
  const go = useRef(null)
  const said = useRef(null)
  // Continue is focused and the explanation comes into view, so Enter (or a tap) moves on
  useEffect(() => {
    if (!go.current) return
    go.current.focus({ preventScroll: true })
    said.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })       // the button is always there: bring the answer above it
  }, [solved])

  const whyOf = choice => result?.choices?.find(c => c.text === choice)?.why

  // The server's reply arrives in the background (the quiz waits for it only after the last question).
  const reply = useRef(null)

  // Mark the answer straight away from the question's answer key; without one (older server) wait for the reply.
  function localResult(choice, timedOut) {
    const k = question.reveal
    if (!k) return null
    return {
      correct: !timedOut && choice === k.answer, answer: k.answer, word: k.word, timed_out: !!timedOut,
      choices: question.choices.map((text, i) => ({ text, why: k.why?.[i] })),
    }
  }

  function send(choice, extra) {
    // No automatic retry: if a first try did reach the server, a second would count for the next question.
    reply.current = onAnswer(choice, extra)
    reply.current.catch(() => {})
    return reply.current
  }

  // Like most quiz apps: a right answer moves on by itself after a moment; after a wrong one (or
  // time up) you read the right answer and tap Continue. The next question is usually already
  // here (sent ahead by the server); the answer is saved in the background.
  function finish(auto) {
    setSolved(true)
    if (auto) timer.current = setTimeout(onNext, RIGHT_MS)
  }

  async function timeUp() {
    if (result || busy) return
    let r = localResult(null, true)
    const pending = send(null, { timed_out: true, ms: limit * 1000 })
    if (!r) { setBusy(true); try { r = await pending } catch { setBusy(false); return } setBusy(false) }
    setResult(r); setPicked(null)
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('warning')
    finish(false)
  }

  async function handleClick(choice) {
    if (solved || busy || tried.includes(choice)) return
    setPicked(choice)
    let r = result
    if (!r) {
      const ms = Math.round(performance.now() - started.current)
      const pending = send(choice, { ms })          // only the first pick is recorded, as before
      r = localResult(choice)
      if (!r) {
        setBusy(true)
        try { r = await pending } catch { setPicked(null); setBusy(false); return }
        setBusy(false)
      }
      setResult(r)
    }
    const isRight = choice === r.answer
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(isRight ? 'success' : 'error')
    if (isRight || !retry) finish(isRight && !tried.length)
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
  const waiting = solved && !result.correct          // wrong or time up: wait for Continue
  let feedback = null
  const lastWrong = !solved && tried.length ? tried[tried.length - 1] : (solved && !result.correct && picked !== result.answer ? picked : null)
  if (!solved && tried.length) feedback = <><b className="no">{t('notThat')}</b> {whyOf(lastWrong)} {t('again')}</>
  else if (solved) {
    const w = result.word
    if (result.timed_out) feedback = <><b className="no">{t('timesUp')}</b> {t('answerIs')} {ans(result.answer)}: {wordLabel(w)}.</>
    else if (result.correct) feedback = <><b className="ok">{t('right')}</b> {wordLabel(w)}</>
    else if (tried.length && picked === result.answer) feedback = <><b className="no">{t('gotItOnTry', tried.length + 1)}</b> {t('stillMiss')}</>
    else feedback = <><b className="no">{t('answerIs')} {ans(result.answer)}.</b> {whyOf(lastWrong)}</>
    if (!result.correct && question.first_time) feedback = <>{feedback} <small className="feedback-free">{t(question.kind === 'grammar' ? 'firstTimeFreeG' : 'firstTimeFree')}</small></>
  }

  return (
    <>
      <div className="tango">
        <div className="tango-meta"><span className="muted" style={{ fontSize: 12 }}>{topicOf(question, lang)}</span><LevelTag level={question.level} /></div>
        <Prompt q={question} w={solved ? result.word : null} />
      </div>
      {limit > 0 && <Timer limit={limit} running={!result} onTimeout={timeUp} />}

      <h2 className="group-title" style={{ marginTop: limit ? 4 : 0 }}>{t(`ask.${question.mode}`)}</h2>
      <div className="choices">
        {question.choices.map((c, i) => (
          <QuizQuestionButton key={c} text={c} state={stateOf(c)} jp={JP_CHOICES.has(question.mode)} fa={fa && (question.mode === 'meaning' || question.mode === 'grammar_meaning')}
            segs={question.choice_segs?.[i]}
            roma={roma ? question.roma?.choices?.[i] : null}
            onClick={handleClick} disabled={solved || busy || tried.includes(c)} />
        ))}
      </div>
      {feedback && <p ref={said} className={`feedback ${solved && result.correct ? 'is-ok' : 'is-no'}`} role="status">
        {solved && <CatSprite key={question.card_number} name={result.correct ? 'jump' : 'oops'} once size={result.correct ? 52 : 64} className="feedback-cat" />}
        <span>{feedback}</span></p>}
      {waiting && !result.timed_out && picked && picked !== result.answer && <AskWhy key={question.card_number} question={question} picked={picked} />}
      {waiting && <div className="quiz-bar"><button ref={go} className="btn quiz-continue" onClick={onNext}>{t('continue')}</button></div>}
    </>
  )
}
