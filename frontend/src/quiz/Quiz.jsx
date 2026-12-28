// Quiz flow:  QuizSetup → QuizQuestion × N → QuizEnd
// (component structure based on caike/React-QuizComponent)
import { useState, useEffect, useRef } from 'react'
import { api, offline } from '../api'
import QuizSetup, { loadLast } from './QuizSetup'
import { useT } from '../i18n'
import QuizQuestion from './QuizQuestion'
import QuizEnd from './QuizEnd'
import { rescuePreset } from '../badges/RescueCard'
import { showBadges } from '../badges/BadgePopup'
import { warmLights } from '../fx/BigWin'
import { warmGlow } from '../fx/spark'
import { prefetchCats } from './catStock'
import { useFocus, useLeaveGuard, askConfirm } from '../hooks/useTelegram'
import Trail from '../Trail'
import { useOpenLevels, useMe } from '../levels'
import { HeartRow, OutOfHearts } from './Hearts'
import { music } from '../music'
import Loading from '../Loading'
import CatSprite, { preloadSprites } from '../CatSprite'

// A quiz with its own rules or its own words (streak rescue, level test, today's path, one word's quiz):
// its settings are used once and never carried into the next quiz
const oneOff = s => !!(s.rescue || s.trial || s.test || s.today || s.around || s.mode === 'grammar')

export default function Quiz({ defaultLevel = 'N5', presetMissed = false, preset = null, onHome }) {
  const open = useOpenLevels()
  // Start from the last quiz's settings when there are some (the level of the user, if new);
  // a level that is locked now goes back to the user's own
  const ownSettings = () => {
    const last = presetMissed ? null : loadLast()
    if ((last?.level && !open.includes(last.level)) || (last && !last.level && open.length < 2))
      return { ...last, level: open.includes(defaultLevel) ? defaultLevel : open[open.length - 1], topic: null }
    return last || { mode: 'meaning', level: defaultLevel, topic: null, missed: presetMissed, count: 10, retry: false, timeLimit: 20 }
  }
  const [settings, setSettings] = useState(() => preset || ownSettings())
  const [phase,    setPhase]    = useState('setup')        // setup | question | end
  // Opened before the user's data was in (a slow start): take their own level once it is known
  useEffect(() => {
    if (phase === 'setup' && !preset && !loadLast()) setSettings(x => ({ ...x, level: defaultLevel }))
  }, [defaultLevel])   // eslint-disable-line react-hooks/exhaustive-deps
  const [question, setQuestion] = useState(null)
  const [progress, setProgress] = useState({ done: 0, total: 0, correct: 0 })
  const [summary,  setSummary]  = useState(null)
  const [rewards,  setRewards]  = useState(null)        // streak rescue, after the last answer
  const [testResult, setTestResult] = useState(null)    // a jump-ahead test: {level, passed, pct, need}
  const [loading,  setLoading]  = useState(false)
  const [auto,     setAuto]     = useState(!!preset)      // starting a rescue quiz by itself
  // Questions by number: the server sends each one a question ahead, so the next is shown the moment
  // you answer. Answers go out one after another (in order) in the background.
  const cards   = useRef({})
  const chain   = useRef(Promise.resolve())
  const pending = useRef(null)
  const failed  = useRef(false)
  const { t, serverMsg } = useT()
  const { me, reload } = useMe()
  const [hearts, setHearts] = useState(() => me?.hearts || null)      // {hearts, max, next_in}
  const [outOfHearts, setOutOfHearts] = useState(false)
  const [empty, setEmpty] = useState(null)
  // This quiz is the last step of today's path (everything else is done, no quiz yet):
  // the results then lead back to Home, where the day is celebrated
  const lastStep = useRef(false)
  const free = !!(settings.rescue || settings.trial || settings.test)   // rescue, Final Trial and level tests cost no hearts
  useEffect(() => { if (me?.hearts && phase !== 'question') setHearts(me.hearts) }, [me?.hearts])
  useFocus(phase === 'question')
  useLeaveGuard(phase === 'question', t('leaveQuiz'))
  // the competitive track while answering, calm again for setup and results
  // harder settings (short timer, high level, reading/fill-in) get a more stressful track
  const [nowPlaying, setNowPlaying] = useState(null)
  useEffect(() => {
    music.setScene(phase === 'question' ? 'quiz' : 'calm', settings)
    setNowPlaying(music.isOn() ? music.nowPlaying() : null)
  }, [phase])
  useEffect(() => () => music.setScene('calm'), [])
  useEffect(() => { if (phase === 'question') { warmLights(); warmGlow() } }, [phase])
  useEffect(() => { preloadSprites('jump', 'oops') }, [])   // the answer cats, ready for the first answer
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
      // a rescue challenge (or the daily path's quiz) doesn't replace your own last settings
      if (!oneOff(s)) try { localStorage.setItem('quizLast', JSON.stringify(s)) } catch { /* storage off */ }
      // today's plan as it is now (the app's copy can be older than the flashcards just done)
      const [q, now] = await Promise.all([
        api.quizStart({ level, topic: missed ? null : topic, total: count, mode, missed_only: missed, time_limit: timeLimit, trial: !!s.trial, rescue: !!s.rescue, test: s.test || null, today: !!s.today, around: s.around || null }),
        s.rescue || s.trial || s.test ? null : api.meQuiet().catch(() => null)])
      const quizStop = now?.path?.find(x => x.id === 'quiz')
      lastStep.current = !!quizStop && !quizStop.done && now.path.every(x => x.done || x.id === 'quiz')
      cards.current = { [q.card_number]: q }
      if (q.upcoming) cards.current[q.upcoming.card_number] = q.upcoming
      chain.current = Promise.resolve(); pending.current = null; failed.current = false
      setQuestion(q); setSummary(null); setTestResult(null)
      prefetchCats()             // the results cat loads while the user answers
      setProgress({ done: 0, total: q.quiz_total, correct: 0 })
      setPhase('question')
      window.scrollTo(0, 0)
      setOutOfHearts(false)
    } catch (e) {
      if (/hearts/i.test(e.message)) { reload?.(); setPhase('nohearts') }
      else if (/^No /.test(e.message) && !offline(e)) { setEmpty(serverMsg(e.message)); setPhase('empty') }   // nothing to ask
      else {
        alert(serverMsg(e.message))
        if (phase === 'setup' && oneOff(s)) setSettings(ownSettings())      // the menu is what they see now
      }
    }
    finally { setLoading(false); setAuto(false) }
  }

  function answer(choice, extra) {
    // move the progress bar at once; the server's numbers replace it when they arrive
    const k = question?.reveal
    const right = !extra?.timed_out && choice === k?.answer
    if (k) setProgress(p => ({ ...p, done: p.done + 1, correct: p.correct + (right ? 1 : 0) }))
    if (k && !right && !free && !question.first_time) setHearts(h => h && { ...h, hearts: Math.max(0, h.hearts - 1) })   // at once; the server confirms
    const p = chain.current.then(() => api.quizAnswer(choice, extra))
    chain.current = p.catch(() => {})
    pending.current = p
    p.then(r => {
      setProgress({ done: r.quiz_done, total: r.quiz_total, correct: r.quiz_correct })
      if (r.hearts) setHearts(r.hearts)
      for (const c of [r.next_card, r.upcoming]) if (c) cards.current[c.card_number] = c
    }).catch(answerFailed)
    return p
  }

  // the answer couldn't be saved (no connection): say so and go back to the setup
  function answerFailed() {
    if (failed.current) return
    failed.current = true
    alert(t('answerFailed'))
    toSetup()
  }

  async function next() {
    const n = question.card_number
    const ready = n < progress.total && cards.current[n + 1]     // hearts never stop a quiz once it started
    if (ready) { setQuestion(ready); window.scrollTo(0, 0); return }
    let r
    try { r = await pending.current } catch { return }          // answerFailed has said so
    if (failed.current) return
    if (r.finished) results(r)
    else { setQuestion(r.next_card); window.scrollTo(0, 0) }
  }

  // the last answer is in: r is the server's reply to it
  function results(r) {
    setSummary(r.summary); setRewards(r.rewards || null); setTestResult(r.test || null); setPhase('end')
    if (r.test?.passed) showBadges([{ id: 'levels_open', level: 1, lv: r.test.level, test: true }], 1200)
    if (r.hearts) setHearts(r.hearts)
    setOutOfHearts(!!r.out_of_hearts); reload?.()
    if (!music.isOn()) api.event('silent_quiz')     // Silent Study
  }

  // Ending early still shows the results for the questions answered so far
  async function stop() {
    const last = await chain.current                     // answers still on their way count first
    if (failed.current) return                           // answerFailed has said so
    if (last?.finished) return results(last)             // it was the last question: the quiz is over, not ended early
    const r = await api.quizStop().catch(() => null)
    setRewards(null)
    if (r?.summary?.total) { setSummary({ ...r.summary, stopped: true }); setPhase('end') }
    else toSetup()
  }

  // Back to the menu, with your own settings again after a one-off quiz
  function toSetup() {
    if (oneOff(settings)) setSettings(ownSettings())
    setPhase('setup')
  }

  if (phase === 'empty') return (
    <div className="screen"><div className="empty"><CatSprite name="search" size={150} />{empty}</div>
      <button className="btn-plain" onClick={toSetup}>{t('otherQuizzes')}</button></div>
  )
  if (phase === 'nohearts') return <div className="screen"><OutOfHearts hearts={hearts} onBack={toSetup} /></div>
  if (phase === 'setup' && auto) return <Loading text={t('starting')} />
  if (phase === 'setup') return <QuizSetup settings={settings} onChange={setSettings} onStart={start} loading={loading} hearts={hearts} />
  if (phase === 'end')   return <QuizEnd summary={summary} outOfHearts={outOfHearts ? hearts : null} hearts={hearts} level={settings.level}
                                  rewards={settings.rescue ? rewards : null} onAgain={start} onHome={onHome} trial={!!settings.trial || !!settings.test} test={testResult} planDone={lastStep.current && !summary?.stopped}
                                  onRescueNext={() => start(rescuePreset(rewards.rescue, settings.level))} onReset={toSetup} />

  return (
    <div className="screen">
      <Trail pct={(progress.done / progress.total) * 100} mood={progress.done && progress.correct / progress.done < .5 ? 'unsure' : 'hello'} />
      <div className="counter">
        <span>{t(`modes.${question.mode}`)?.[0]}</span>
        {nowPlaying && <span className="now-playing" dir="ltr">♪ {nowPlaying}</span>}
        {hearts && !free && <HeartRow hearts={hearts.hearts} max={hearts.max} small />}
        <span>{t('of', question.card_number, progress.total)}</span>
      </div>

      <QuizQuestion key={question.card_number} question={question} onAnswer={answer} onNext={next} retry={settings.retry} />

      <div style={{ marginTop: 28, textAlign: 'center' }}>
        <button className="btn-text btn-danger" onClick={() => askConfirm(t('endQuizConfirm'), stop)}>{t('endQuiz')}</button>
      </div>
    </div>
  )
}

