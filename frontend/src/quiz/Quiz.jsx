// Quiz flow:  QuizSetup → QuizQuestion × N → QuizEnd
// (component structure based on caike/React-QuizComponent)
import { useState, useEffect, useRef } from 'react'
import { api } from '../api'
import QuizSetup, { loadLast } from './QuizSetup'
import { useT } from '../i18n'
import QuizQuestion from './QuizQuestion'
import QuizEnd from './QuizEnd'
import { rescuePreset } from '../badges/RescueCard'
import { prefetchCats } from './catStock'
import { useFocus } from '../hooks/useTelegram'
import Trail from '../Trail'
import { music } from '../music'

export default function Quiz({ defaultLevel = 'N4', presetMissed = false, preset = null }) {
  // Start from the last quiz's settings when there are some (the level of the user, if new)
  const [settings, setSettings] = useState(() => {
    if (preset) return preset
    const last = presetMissed ? null : loadLast()
    return last || { mode: 'meaning', level: defaultLevel, topic: null, missed: presetMissed, count: 10, retry: false, timeLimit: 30 }
  })
  const [phase,    setPhase]    = useState('setup')        // setup | question | end
  const [question, setQuestion] = useState(null)
  const [progress, setProgress] = useState({ done: 0, total: 0, correct: 0 })
  const [summary,  setSummary]  = useState(null)
  const [rewards,  setRewards]  = useState(null)        // paw points and streak rescue, after the last answer
  const [loading,  setLoading]  = useState(false)
  const [auto,     setAuto]     = useState(!!preset)      // starting a rescue quiz by itself
  const [missed,   setMissed]   = useState(null)          // the answer you just missed, shown on the next card
  // Questions by number: the server sends each one a question ahead, so the next is shown the moment
  // you answer. Answers go out one after another (in order) in the background.
  const cards   = useRef({})
  const chain   = useRef(Promise.resolve())
  const pending = useRef(null)
  const failed  = useRef(false)
  const { t, serverMsg } = useT()
  useFocus(phase === 'question')
  // the competitive track while answering, calm again for setup and results
  // harder settings (short timer, high level, reading/fill-in) get a more stressful track
  const [nowPlaying, setNowPlaying] = useState(null)
  useEffect(() => {
    music.setScene(phase === 'question' ? 'quiz' : 'calm', settings)
    setNowPlaying(music.isOn() ? music.nowPlaying() : null)
  }, [phase])
  useEffect(() => () => music.setScene('calm'), [])
  // opened from the streak rescue card: go straight to the challenge quiz
  useEffect(() => { if (preset) start(preset) }, [])

  // start(): with the current settings; start(s): with these (e.g. "Same as last time").
  // QuizEnd's button passes a click event, which is ignored.
  async function start(given) {
    const s = given?.mode ? given : settings
    if (s !== settings) setSettings(s)
    setLoading(true)
    try {
      const { mode, level, topic, missed, count, timeLimit } = s
      // a rescue challenge doesn't replace your own last settings
      if (!s.rescue && !s.trial) try { localStorage.setItem('quizLast', JSON.stringify(s)) } catch { /* storage off */ }
      const q = await api.quizStart({ level, topic: missed ? null : topic, total: count, mode, missed_only: missed, time_limit: timeLimit, trial: !!s.trial })
      cards.current = { [q.card_number]: q }
      if (q.upcoming) cards.current[q.upcoming.card_number] = q.upcoming
      chain.current = Promise.resolve(); pending.current = null; failed.current = false
      setQuestion(q); setSummary(null); setMissed(null)
      prefetchCats()             // the results cat loads while the user answers
      setProgress({ done: 0, total: q.quiz_total, correct: 0 })
      setPhase('question')
      window.scrollTo(0, 0)
    } catch (e) { alert(serverMsg(e.message)) }
    finally { setLoading(false); setAuto(false) }
  }

  function answer(choice, extra) {
    // move the progress bar at once; the server's numbers replace it when they arrive
    const k = question?.reveal
    if (k) setProgress(p => ({ ...p, done: p.done + 1, correct: p.correct + (!extra?.timed_out && choice === k.answer ? 1 : 0) }))
    const p = chain.current.then(() => api.quizAnswer(choice, extra))
    chain.current = p.catch(() => {})
    pending.current = p
    p.then(r => {
      setProgress({ done: r.quiz_done, total: r.quiz_total, correct: r.quiz_correct })
      for (const c of [r.next_card, r.upcoming]) if (c) cards.current[c.card_number] = c
    }).catch(answerFailed)
    return p
  }

  // the answer couldn't be saved (no connection): say so and go back to the setup
  function answerFailed() {
    if (failed.current) return
    failed.current = true
    alert(t('answerFailed'))
    setPhase('setup')
  }

  async function next(last) {
    setMissed(last && !last.correct ? last : null)
    const n = question.card_number
    const ready = n < progress.total && cards.current[n + 1]
    if (ready) { setQuestion(ready); window.scrollTo(0, 0); return }
    let r
    try { r = await pending.current } catch { return }          // answerFailed has said so
    if (failed.current) return
    if (r.finished) {
      setSummary(r.summary); setRewards(r.rewards || null); setPhase('end')
      if (!music.isOn()) api.event('silent_quiz')     // Silent Study
    }
    else { setQuestion(r.next_card); window.scrollTo(0, 0) }
  }

  // Ending early still shows the results for the questions answered so far
  async function stop() {
    await chain.current                                  // answers still on their way count first
    const r = await api.quizStop().catch(() => null)
    setRewards(null)
    if (r?.summary?.total) { setSummary(r.summary); setPhase('end') }
    else setPhase('setup')
  }

  if (phase === 'setup' && auto) return <div className="loading">{t('starting')}</div>
  if (phase === 'setup') return <QuizSetup settings={settings} onChange={setSettings} onStart={start} loading={loading} />
  if (phase === 'end')   return <QuizEnd summary={summary} rewards={settings.rescue ? rewards : null} onAgain={start}
                                  onRescueNext={() => start(rescuePreset(rewards.rescue, settings.level))} onReset={() => setPhase('setup')} />

  return (
    <div className="screen">
      <Trail pct={(progress.done / progress.total) * 100} mood={progress.done && progress.correct / progress.done < .5 ? 'unsure' : 'hello'} />
      <div className="counter">
        <span>{t(`modes.${question.mode}`)?.[0]}</span>
        {nowPlaying && <span className="now-playing" dir="ltr">♪ {nowPlaying}</span>}
        <span>{t('of', question.card_number, progress.total)}</span>
      </div>

      {missed && <MissedLine m={missed} />}
      <QuizQuestion key={question.card_number} question={question} onAnswer={answer} onNext={next} retry={settings.retry} />

      <div style={{ marginTop: 28, textAlign: 'center' }}>
        <button className="btn-text btn-danger" onClick={stop}>{t('endQuiz')}</button>
      </div>
    </div>
  )
}

// The question before this one, if you missed it: its answer, small, above the new question.
function MissedLine({ m }) {
  const { t, fa } = useT()
  const w = m.word || {}
  const sub = [w.reading, fa ? '' : w.romaji].filter(Boolean).join(', ')
  return (
    <p className="missed-line" role="status">
      <b>{m.timed_out ? t('timesUp') : t('lastOne')}</b>{' '}
      <bdi className="jp">{w.kanji}</bdi>{sub && <> <span className="muted">({sub})</span></>}
      {' = '}<bdi>{fa ? (w.persian || w.english) : w.english}</bdi>
    </p>
  )
}
