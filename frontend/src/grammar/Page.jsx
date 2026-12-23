// A grammar lesson in three calm screens per point: the rule with one sentence, the examples from easy to hard one
// at a time (they are read aloud and move on by themselves), then one question on what a new sentence means.
// Each screen has one thing to look at and one big button, and answers to the finger: the grammar is dropped into
// the sentence, a tapped word shows its meaning, example cards are swiped. A right answer goes on by itself.
// Content: data/grammar/practice.txt. onEnd({ right, missed }): how the question of each point went at the first try.
// The place in the lesson is kept on this phone, so a long lesson can be left and taken up again at the same point.
import { useEffect, useMemo, useRef, useState } from 'react'
import { m as motion } from 'motion/react'
import { useT } from '../i18n'
import { useBack } from '../hooks/useTelegram'
import Icon from '../Icon'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { shuffle } from '../kana/quiz'
import Cards from './Cards'
import Jp from './Jp'
import { Pattern } from './Point'
import { Mixed, Phrases, haptic, own } from './Teach'
import { GS, meaning } from './strings'
import { useVoice } from './voice'
import './page.css'

const TURN = 1500                                           // ms to enjoy a right answer before the lesson goes on
const SCREENS = 3
const dirOf = lang => (lang === 'fa' ? 'rtl' : 'ltr')

const placeKey = id => `grammarPlay:${id}`
function savedPlace(id, points) {
  try {
    const x = JSON.parse(localStorage.getItem(placeKey(id)))
    const ids = [...x.right, ...x.missed]
    const fits = x.i > 0 && x.i < points.length && ids.length === x.i && points.slice(0, x.i).every(p => ids.includes(p.id))
    return fits ? x : null
  } catch { return null }
}
function keepPlace(id, i, score) {
  try { localStorage.setItem(placeKey(id), JSON.stringify({ i, ...score })) } catch { /* storage off */ }
}
export function forgetPlace(id) { try { localStorage.removeItem(placeKey(id)) } catch { /* storage off */ } }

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

const SPRING = { type: 'spring', stiffness: 460, damping: 24 }

function Rule({ p, voice, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const dir = dirOf(lang)
  const x = p.practice, map = x.map, l = lang === 'fa' ? 'fa' : 'en'
  const said = map[`said_${l}`]
  const word = Object.fromEntries([...said, ...(map[`tags_${l}`] || [])])
  const isGrammar = segs => segs.some(y => y[2] === 1)
  const grammar = map.pieces.filter(isGrammar)
  const [placed, setPlaced] = useState(false)               // the grammar is in the sentence
  const [open, setOpen] = useState(null)                    // the word that was tapped
  function place() {
    if (placed) return
    haptic('success'); setPlaced(true)
    if (voice.can) voice.play([map], 0)
  }
  return <>
    <header className="g-head">
      <Pattern p={p} />
      <p dir={dir}>{meaning(p, lang)}</p>
    </header>
    <div className="pg-main">
      <p className="pg-rule" dir={dir}><Mixed text={own({ en: x.rule_en, fa: x.rule_fa }, lang)} /></p>
      <section className={`pg-card pg-build ${placed ? 'is-placed' : ''}`}>
        <div className="pg-pieces" dir="ltr">
          {map.pieces.map((segs, j) => (isGrammar(segs) && !placed
            ? <span key={j} className="pg-gap" aria-hidden="true"><Jp segs={segs} /></span>
            : <motion.button key={j} type="button" className="pg-word" aria-pressed={open === j} whileTap={{ scale: .92 }}
              initial={isGrammar(segs) ? { y: 56, scale: .8, opacity: 0 } : false} animate={{ y: 0, scale: 1, opacity: 1 }} transition={SPRING}
              onClick={() => { haptic('tap'); setOpen(open === j ? null : j) }}>
              <Jp segs={segs} />{open === j && <small dir={dir}>{word[j + 1].replace(/[.。]$/, '')}</small>}
            </motion.button>))}
        </div>
        <div className="pg-under">
          {placed ? <>
            <div className="pg-told-line">
              <p className="pg-said" dir={dir}>{said.map(([k, text], j) => <span key={j}>{j > 0 && !/^[’'?!؟,،]/.test(text) ? ' ' : ''}
                <span className={open === k - 1 ? 'is-on' : ''}>{text}</span></span>)}</p>
              {voice.can && <button type="button" className={`icon-btn small pg-hear ${voice.now === 0 ? 'is-on' : ''}`} aria-label={s.hear}
                onClick={() => { haptic('tap'); voice.play([map], 0) }}><Icon name="sound" size={18} /></button>}
            </div>
            <p className="pg-hint">{s.tapWords}</p>
          </> : <>
            <motion.button type="button" className="pg-tile" dir="ltr" onClick={place} whileTap={{ scale: .95 }} whileDrag={{ scale: 1.08 }}
              drag dragSnapToOrigin dragElastic={1} dragConstraints={{ top: 0, bottom: 0, left: 0, right: 0 }}
              onDragEnd={(e, d) => { if (d.offset.y < -30) place() }}>
              {grammar.map((segs, j) => <span key={j}>{j > 0 && ' … '}<Jp segs={segs.map(([a, b]) => [a, b, 0])} /></span>)}
            </motion.button>
            <p className="pg-hint">{s.putItIn}</p>
          </>}
        </div>
      </section>
    </div>
    <div className="k-actionbar"><button className={placed ? 'btn' : 'btn-plain'} onClick={onDone}>{s.seeExamples}</button></div>
  </>
}

function Sentences({ items, voice, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [seen, setSeen] = useState(false)                   // the last one was reached
  return <>
    <h2 className="pg-title">{s.examples}</h2>
    <div className="pg-main"><Cards items={items} voice={voice} onLast={() => setSeen(true)} /></div>
    <div className="k-actionbar"><button className={seen ? 'btn' : 'btn-plain'} onClick={onDone}>{s.check}</button></div>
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
      <motion.section className={`pg-card pg-ask ${right ? 'is-right' : ''}`} transition={{ duration: .4 }}
        animate={!answered ? {} : right ? { scale: [1, 1.05, 1] } : { x: [0, -9, 9, -5, 5, 0] }}><p dir="ltr"><Phrases line={x.ask.line} /></p></motion.section>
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
