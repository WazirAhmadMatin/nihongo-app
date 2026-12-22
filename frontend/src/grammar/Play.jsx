// A grammar lesson that teaches first and asks after. The teaching half is in Teach.jsx: words to change, the rule,
// its forms, a common mistake, sentences from easy to hard. Only then the questions: what it means, which form
// fits, and a real sentence to build from tiles where there is one.
// Content: data/grammar/practice.txt.
// onEnd({ right, missed }): whether the last step of each point was right at the first try. The place in the
// lesson is kept on this phone, so a long lesson can be left and taken up again at the same point.
import { useMemo, useRef, useState, useEffect } from 'react'
import { useT } from '../i18n'
import Icon from '../Icon'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { shuffle } from '../kana/quiz'
import { Source } from './Examples'
import Jp from './Jp'
import { See, Forms, Careful, Deck, Mixed, haptic, label, own } from './Teach'
import { GS } from './strings'
import './play.css'

const textOf = segs => segs.map(x => x[0]).join('')

const placeKey = id => `grammarPlay:${id}`
export function savedPlace(id, points) {
  try {
    const x = JSON.parse(localStorage.getItem(placeKey(id)))
    const ids = [...x.right, ...x.missed]
    const fits = x.i > 0 && x.i < points.length && ids.length === x.i && points.slice(0, x.i).every(p => ids.includes(p.id))
    return fits ? x : null
  } catch { return null }
}
export function keepPlace(id, i, score) {
  try { localStorage.setItem(placeKey(id), JSON.stringify({ i, ...score })) } catch { /* storage off */ }
}
export function forgetPlace(id) { try { localStorage.removeItem(placeKey(id)) } catch { /* storage off */ } }

export default function Play({ id: lesson, points, onEnd, onStarted }) {
  const [from] = useState(() => savedPlace(lesson, points))
  const [i, setI] = useState(from?.i || 0)
  const [step, setStep] = useState(0)
  const score = useRef({ right: from?.right || [], missed: from?.missed || [] })
  useEffect(() => { window.scrollTo(0, 0) }, [i, step])
  const go = n => { onStarted(); setStep(n) }
  function next() {
    if (i === points.length - 1) return onEnd(score.current)
    keepPlace(lesson, i + 1, score.current)
    setI(i + 1); setStep(0)
  }
  // only the first try counts, even when the learner goes back to the rule and answers again
  function checked(ok) {
    const { right, missed } = score.current, id = points[i].id
    if (!right.includes(id) && !missed.includes(id)) (ok ? right : missed).push(id)
  }
  return <Work key={points[i].id} p={points[i]} i={i} n={points.length} step={step} go={go} onNext={next}
    onChecked={checked} />
}

const STEPS = ['see', 'forms', 'careful', 'examples', 'meaning', 'try', 'build']

function Work({ p, i, n, step, go, onNext, onChecked }) {
  const { lang, ratio } = useT()
  const s = GS[lang] || GS.en
  const build = p.practice.build
  const at = STEPS[step]
  const on = () => go(step + 1)
  const next = i < n - 1 ? s.nextPoint : s.finishLesson
  return (
    <div className="k-lesson p-work">
      <div className="k-lesson-top">
        <button className="icon-btn small k-back" onClick={() => go(step - 1)} disabled={step === 0} aria-label={s.back}>
          <Icon name="chev" size={18} className="k-prev-ic" /></button>
        <div className="k-segs">{Array.from({ length: n }, (_, j) =>
          <i key={j} className={j < i ? 'on' : j === i ? 'half' : ''} style={{ '--p': `${10 + (90 * step) / (STEPS.length - (build ? 0 : 1))}%` }} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, n)}</span>
      </div>
      <div key={at} className="k-stage p-stage">
        {at === 'see' && <See p={p} onDone={on} />}
        {at === 'forms' && <Forms p={p} onDone={on} />}
        {at === 'careful' && <Careful p={p} onDone={on} />}
        {at === 'examples' && <Deck items={p.examples} onDone={on} next={s.checkYourself} />}
        {at === 'meaning' && <Meaning p={p} onDone={on} />}
        {at === 'try' && <Try p={p} onPicked={build ? null : onChecked} onDone={build ? on : onNext} next={build ? s.buildIt : next} />}
        {at === 'build' && <Build x={build} onChecked={onChecked} onDone={onNext} next={next} />}
      </div>
    </div>
  )
}

// What does it mean? A wrong pick can be tried again; it doesn't count in the score.
function Meaning({ p, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const x = p.practice
  const options = useMemo(() => shuffle([0, 1, 2]), [])     // 0 is the right one
  const [tried, setTried] = useState([])
  const found = tried.includes(0)
  function pick(o) {
    if (found || tried.includes(o)) return
    setTried([...tried, o]); haptic(o === 0 ? 'success' : 'error')
  }
  return <>
    <h1 className="p-title"><Mixed text={s.whatDoesItMean(label(x.rule[1].flat()))} /></h1>
    <div className="choices">
      {options.map(o => <QuizQuestionButton key={o} text={x[lang === 'fa' ? 'guess_fa' : 'guess_en'][o]} disabled={found || tried.includes(o)}
        state={!tried.includes(o) ? 'idle' : o === 0 ? 'correct' : 'tried'} onClick={() => pick(o)} />)}
    </div>
    {tried.length > 0 && <p className="p-tried" role="status"><b className={found ? 'ok' : 'no'}>{found ? s.right : s.lookAgain}</b></p>}
    {found && <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.nextQuestion}</button></div>}
  </>
}

// One question: the point in another sentence. It counts when there is no sentence to build after it.
function Try({ p, onPicked, onDone, next }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [q] = useState(() => p.questions[Math.floor(Math.random() * p.questions.length)])
  const options = useMemo(() => shuffle(q.options.map((segs, i) => ({ segs, ok: i === 0 }))), [q])      // the first one is right
  const [picked, setPicked] = useState(null)
  const answered = picked != null, right = answered && options[picked].ok
  function pick(j) {
    if (answered) return
    setPicked(j); onPicked?.(options[j].ok); haptic(options[j].ok ? 'success' : 'error')
  }
  return <>
    <h1 className="p-title">{s.fill}</h1>
    <div className="k-q-sentence"><Jp segs={q.segs} blank={!answered} />
      <small className="g-tr" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(q, lang)}</small></div>
    <div className="choices">
      {options.map((o, j) => <QuizQuestionButton key={j} jp disabled={answered} text={<Jp segs={o.segs} />}
        state={!answered ? 'idle' : o.ok ? (j === picked ? 'correct' : 'reveal') : j === picked ? 'wrong' : 'idle'} onClick={() => pick(j)} />)}
    </div>
    {answered && <p className="p-tried" role="status"><b className={right ? 'ok' : 'no'}>{right ? s.right : s.wrong}</b></p>}
    {answered && <div className="k-actionbar"><button className="btn" onClick={onDone}>{next}</button></div>}
  </>
}

// Tiles to tap into a line. A tile in the line is taken out again with a tap.
function Build({ x, onChecked, onDone, next }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const tiles = useMemo(() => {
    const all = [...x.tiles, ...x.extra.map(e => e.tile)].map(segs => ({ segs, text: textOf(segs) }))
    let mixed = shuffle(all)
    while (mixed.map(t => t.text).join('').startsWith(x.orders[0])) mixed = shuffle(all)
    return mixed
  }, [x])
  const [line, setLine] = useState([])                      // places in tiles, in the order tapped
  const [state, setState] = useState(null)                  // null | right | wrong
  const words = line.map(k => tiles[k].text)
  const extra = x.extra.find(e => words.includes(textOf(e.tile)))
  const change = f => { if (state !== 'right') { setLine(f); setState(null) } }
  function check() {
    const ok = x.orders.includes(words.join(''))
    onChecked(ok)
    setState(ok ? 'right' : 'wrong'); haptic(ok ? 'success' : 'error')
  }
  const hint = extra ? `${own(extra, lang)} ${s.takeItOut}` : line.length < x.tiles.length ? s.tooShort : s.otherOrder
  return <>
    <h1 className="p-title">{s.buildIt}</h1>
    <p className="p-goal">{own(x, lang)}</p>
    <div className={`p-line is-${state || 'open'}`} dir="ltr" aria-label={s.yourLine} role="group">
      {!line.length && <span className="p-line-hint" dir="auto">{s.tapTiles}</span>}
      {line.map(k => <button type="button" key={k} disabled={state === 'right'}
        className={`p-tile ${state === 'wrong' && extra && tiles[k].text === textOf(extra.tile) ? 'is-bad' : ''}`}
        onClick={() => change(l => l.filter(j => j !== k))}><Jp segs={tiles[k].segs} /></button>)}
    </div>
    {state && <div className={`feedback p-feedback ${state === 'right' ? 'is-ok' : 'is-no'}`} role="status">
      <b className={state === 'right' ? 'ok' : 'no'}>{state === 'right' ? s.perfect : s.soClose}</b>
      {state === 'right' ? <Source x={x.source} /> : <span><Mixed text={hint} /></span>}
    </div>}
    {state !== 'right' && <div className="p-bank" dir="ltr">
      {tiles.map((t, k) => <button type="button" key={k} className={`p-tile ${line.includes(k) ? 'is-used' : ''}`}
        disabled={line.includes(k)} onClick={() => change(l => [...l, k])}><Jp segs={t.segs} /></button>)}
    </div>}
    <div className="k-actionbar">
      {state === 'right' ? <button className="btn" onClick={onDone}>{next}</button>
        : <button className="btn" disabled={!line.length || state === 'wrong'} onClick={check}>{s.checkLine}</button>}
    </div>
  </>
}
