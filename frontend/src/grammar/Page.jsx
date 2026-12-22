// A grammar lesson in three calm screens per point: the rule with one sentence, the examples from easy to hard one
// at a time (they are read aloud and move on by themselves), then one question on what a new sentence means.
// Each screen has one thing to look at and one big button. A right answer goes on by itself.
// Content: "map" and "ask" lines in data/grammar/practice.txt. onEnd({ right, missed }) as in Play.jsx.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n'
import { useBack } from '../hooks/useTelegram'
import Icon from '../Icon'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { shuffle } from '../kana/quiz'
import { Source } from './Examples'
import Jp from './Jp'
import { keepPlace, savedPlace } from './Play'
import { Mixed, Phrases, haptic, own } from './Teach'
import { GS, meaning, patternOf } from './strings'
import { useVoice } from './voice'
import './page.css'

const TURN = 1500                                           // ms to enjoy a right answer before the lesson goes on
const SCREENS = 3
const dirOf = lang => (lang === 'fa' ? 'rtl' : 'ltr')

export default function Page({ id: lesson, points, onEnd, onStarted }) {
  const { ratio } = useT()
  const [from] = useState(() => savedPlace(lesson, points))
  const [at, setAt] = useState({ i: from?.i || 0, screen: 0 })
  const score = useRef({ right: from?.right || [], missed: from?.missed || [] })
  const voice = useVoice()
  const { i, screen } = at
  const p = points[i], n = points.length
  useEffect(() => { window.scrollTo(0, 0) }, [at])
  useBack(() => show(screen - 1), screen > 0)               // on the rule, back leaves the lesson

  function show(to) { voice.stop(); setAt({ i, screen: to }) }
  function examples() {                                     // the tap that opens them may also start the voice
    haptic('tap'); show(1)
    if (voice.can) voice.play(p.examples, 0)
  }
  function checked(ok) {                                    // the first answer counts, also when the screen is seen again
    const { right, missed } = score.current
    if (!right.includes(p.id) && !missed.includes(p.id)) (ok ? right : missed).push(p.id)
    onStarted()
  }
  function next() {
    if (i === n - 1) return onEnd(score.current)
    keepPlace(lesson, i + 1, score.current)
    setAt({ i: i + 1, screen: 0 })
  }

  return (
    <div className="k-lesson pg">
      <div className="k-lesson-top">
        <div className="k-segs">{points.map((x, j) =>
          <i key={x.id} className={j < i ? 'on' : j === i ? 'half' : ''} style={{ '--p': `${(100 * (screen + 1)) / (SCREENS + 1)}%` }} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, n)}</span>
      </div>
      <div key={`${i}.${screen}`} className="k-stage pg-screen">
        {screen === 0 ? <Rule p={p} voice={voice} onDone={examples} />
          : screen === 1 ? <Sentences items={p.examples} voice={voice} onDone={() => { haptic('tap'); show(2) }} />
            : <Ask p={p} last={i === n - 1} onPicked={checked} onNext={next} />}
      </div>
    </div>
  )
}

function Rule({ p, voice, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const x = p.practice, m = x.map, l = lang === 'fa' ? 'fa' : 'en'
  const word = Object.fromEntries([...m[`said_${l}`], ...(m[`tags_${l}`] || [])])
  const said = m[`said_${l}`].map(([, t], j) => (j > 0 && !/^[’?؟]/.test(t) ? ' ' : '') + t).join('')
  return <>
    <header className="g-head">
      <h1 className="jp" lang="ja" dir="ltr">{patternOf(p, lang)}</h1>
      <p dir={dirOf(lang)}>{meaning(p, lang)}</p>
    </header>
    <div className="pg-main">
      <p className="pg-rule" dir={dirOf(lang)}><Mixed text={own({ en: x.rule_en, fa: x.rule_fa }, lang)} /></p>
      <section className="pg-card">
        <div className="pg-pieces" dir="ltr">
          {m.pieces.map((segs, j) => <span key={j}><Jp segs={segs} /><small dir={dirOf(lang)}>{word[j + 1].replace(/[.。]$/, '')}</small></span>)}
        </div>
        <p className="pg-said" dir={dirOf(lang)}>{said}</p>
        {voice.can && <button type="button" className={`pg-hear ${voice.now === 0 ? 'is-on' : ''}`} onClick={() => { haptic('tap'); voice.play([m], 0) }}>
          <Icon name="sound" size={18} />{s.hear}</button>}
      </section>
    </div>
    <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.seeExamples}</button></div>
  </>
}

// One sentence at a time. While the voice reads, the card follows it to the end; the arrows work without it too.
function Sentences({ items, voice, onDone }) {
  const { lang, ratio } = useT()
  const s = GS[lang] || GS.en
  const [k, setK] = useState(0)
  const { now, can, play, stop } = voice
  useEffect(() => { if (now != null) setK(now) }, [now])
  const read = from => play(items, from, items.length - 1, lang === 'fa' ? 'fa' : 'en')
  function move(to) {
    haptic('tap'); setK(to)
    if (now != null) read(to)
  }
  const last = k === items.length - 1
  const e = items[k]
  return <>
    <h2 className="pg-title">{s.examples}</h2>
    <div className="pg-main">
      <section className="pg-card pg-one" aria-live="polite">
        <div key={k} className="pg-line">
          <Jp segs={e.segs} />
          <p className="pg-said" dir={dirOf(lang)}>{own(e, lang)}</p>
        </div>
        <Source x={e.source} />
      </section>
      <div className="pg-player">
        <button type="button" className="icon-btn" onClick={() => move(k - 1)} disabled={k === 0} aria-label={s.prevSentence}><Icon name="chev" size={20} className="k-prev-ic" /></button>
        {can && <button type="button" className="pg-play" onClick={() => { haptic('tap'); if (now != null) stop(); else read(last ? 0 : k) }}
          aria-label={now != null ? s.pause : s.hearAll}><Icon name={now != null ? 'pause' : 'play'} size={26} /></button>}
        <button type="button" className="icon-btn" onClick={() => move(k + 1)} disabled={last} aria-label={s.nextSentence}><Icon name="chev" size={20} className="pg-next-ic" /></button>
      </div>
      <p className="pg-count">{ratio(k + 1, items.length)}</p>
    </div>
    <div className="k-actionbar"><button className={last ? 'btn' : 'btn-plain'} onClick={onDone}>{s.check}</button></div>
  </>
}

function Ask({ p, last, onPicked, onNext }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const x = p.practice
  const options = useMemo(() => shuffle(own(x.ask, lang).map((text, i) => ({ text, ok: i === 0 }))), [])      // the first one is right
  const [picked, setPicked] = useState(null)
  const answered = picked != null, right = answered && options[picked].ok
  const go = useRef(onNext)
  go.current = onNext
  useEffect(() => {
    if (!right) return
    const t = setTimeout(() => go.current(), TURN)
    return () => clearTimeout(t)
  }, [right])
  function pick(j) {
    if (answered) return
    setPicked(j); onPicked(options[j].ok); haptic(options[j].ok ? 'success' : 'error')
  }
  return <>
    <h2 className="pg-title">{s.whatSays}</h2>
    <div className="pg-main">
      <section className="pg-card pg-ask"><p dir="ltr"><Phrases line={x.ask.line} /></p></section>
      <div className="choices">
        {options.map((o, j) => <QuizQuestionButton key={j} disabled={answered} text={o.text}
          state={!answered ? 'idle' : o.ok ? (j === picked ? 'correct' : 'reveal') : j === picked ? 'wrong' : 'idle'} onClick={() => pick(j)} />)}
      </div>
      {answered && <div className="pg-told" role="status">
        <b className={right ? 'ok' : 'no'}>{right ? s.right : s.wrong}</b>
        {!right && <p dir={dirOf(lang)}><Mixed text={own({ en: x.rule_en, fa: x.rule_fa }, lang)} /></p>}
      </div>}
    </div>
    {answered && !right && <div className="k-actionbar"><button className="btn" onClick={onNext}>{last ? s.finishLesson : s.nextPoint}</button></div>}
  </>
}
