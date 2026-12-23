// A lesson of a case (Case.jsx): points that look alike, two at a time. First both in almost the same sentence, with what
// each tells you; then their examples; then a sentence of the case for each, to complete with the right one.
// Content: data/grammar/cases. onEnd({ right, missed }): how each point went at the first try.
import { useEffect, useMemo, useRef, useState } from 'react'
import { m as motion } from 'motion/react'
import { useT } from '../i18n'
import { useBack } from '../hooks/useTelegram'
import Icon from '../Icon'
import { shuffle } from '../kana/quiz'
import Cards from './Cards'
import Jp from './Jp'
import { keepPlace, savedPlace } from './place'
import { Mixed, haptic, own } from './Teach'
import { GS } from './strings'
import { useVoice } from './voice'
import './page.css'
import './case.css'

const dirOf = lang => (lang === 'fa' ? 'rtl' : 'ltr')
const wordOf = x => x.see.line.flat().filter(y => y[2]).map(([a, b]) => [a, b, 0])      // the pattern, as it stands in its sentence
const Line = ({ line, blank }) => line.map((segs, i) => <span key={i} className="p-phrase"><Jp segs={segs} blank={blank} /></span>)

export default function Compare({ id, pairs, points, onEnd, onStarted }) {
  const { ratio } = useT()
  const [from] = useState(() => savedPlace(id, pairs.map(p => p.map(x => x.id))))
  const [at, setAt] = useState({ i: from?.i || 0, screen: 0 })
  const score = useRef({ right: from?.right || [], missed: from?.missed || [] })
  const voice = useVoice()
  const { i, screen } = at
  const pair = pairs[i], screens = 2 + pair.length
  const tries = useMemo(() => shuffle(pair), [pair])
  useEffect(() => { window.scrollTo(0, 0) }, [at])
  useBack(() => show(screen - 1), screen > 0)

  function show(to) { voice.stop(); setAt({ i, screen: to }) }
  function picked(x, ok) {                                  // the first answer counts
    const { right, missed } = score.current
    if (!right.includes(x.id) && !missed.includes(x.id)) (ok ? right : missed).push(x.id)
    onStarted()
  }
  function next() {
    if (screen < screens - 1) return show(screen + 1)
    if (i === pairs.length - 1) return onEnd(score.current)
    keepPlace(id, i + 1, score.current)
    voice.stop(); setAt({ i: i + 1, screen: 0 })
  }
  return (
    <div className="k-lesson pg">
      <div className="k-lesson-top">
        <div className="k-segs">{pairs.map((x, j) =>
          <i key={j} className={j < i ? 'on' : j === i ? 'half' : ''} style={{ '--p': `${(100 * (screen + 1)) / (screens + 1)}%` }} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, pairs.length)}</span>
      </div>
      <div key={`${i}.${screen}`} className="k-stage pg-screen">
        {screen === 0 ? <Both pair={pair} voice={voice} onDone={() => { haptic('tap'); next() }} />
          : screen === 1 ? <Examples pair={pair} points={points} voice={voice} onDone={() => { haptic('tap'); next() }} />
            : <Try x={tries[screen - 2]} pair={pair} voice={voice} onPicked={picked} onNext={next} />}
      </div>
    </div>
  )
}

function Both({ pair, voice, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const dir = dirOf(lang)
  return <>
    <h2 className="pg-title">{s.oneWord}</h2>
    <div className="pg-main cs-both">
      {pair.map((x, j) => <button key={x.id} type="button" className={`cs-see ${voice.now === j ? 'is-now' : ''}`} disabled={!voice.can}
        aria-label={`${x.see.jp} ${own(x.see, lang)}`} onClick={() => { haptic('tap'); voice.play(pair.map(y => y.see), j, j) }}>
        {x.at && <small className="cs-at" dir={dir}>{own(x.at, lang)}</small>}
        <span className="cs-jp" dir="ltr"><Line line={x.see.line} /></span>
        <span className="cs-said" dir={dir}>{own(x.see, lang)}{voice.can && <Icon name="sound" size={18} />}</span>
      </button>)}
      <ul className="cs-tips" dir={dir}>
        {pair.map(x => <li key={x.id}><b><Jp segs={wordOf(x)} /></b> <span>{s.tells(own(x.tip, lang))}</span></li>)}
      </ul>
    </div>
    <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.seeExamples}</button></div>
  </>
}

function Examples({ pair, points, voice, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [j, setJ] = useState(0)
  const turn = k => { if (k !== j) { haptic('tap'); voice.stop(); setJ(k) } }
  return <>
    <h2 className="pg-title">{s.examples}</h2>
    <div className="pg-main">
      <div className="seg cs-words" dir="ltr">{pair.map((x, k) => <button key={x.id} type="button" aria-pressed={k === j} onClick={() => turn(k)}><Jp segs={wordOf(x)} /></button>)}</div>
      <Cards key={j} items={points.find(p => p.id === pair[j].id).examples} voice={voice} />
    </div>
    <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.seeWord}</button></div>
  </>
}

function Try({ x, pair, voice, onPicked, onNext }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const dir = dirOf(lang)
  const [picked, setPicked] = useState(null)
  const answered = picked != null, right = picked === x.id
  function pick(y) {
    if (answered) return
    setPicked(y.id); onPicked(x, y.id === x.id); haptic(y.id === x.id ? 'success' : 'error')
    if (voice.can) voice.play([x.try], 0)
  }
  return <>
    <h2 className="pg-title">{s.fill}</h2>
    <div className="pg-main">
      <motion.section className={`pg-card pg-ask ${right ? 'is-right' : ''}`} transition={{ duration: .4 }}
        animate={!answered ? {} : right ? { scale: [1, 1.04, 1] } : { x: [0, -9, 9, -5, 5, 0] }}>
        {x.at && <small className="cs-at" dir={dir}>{own(x.at, lang)}</small>}
        <p dir="ltr"><Line line={x.try.line} blank={!answered} /></p>
        <p className="cs-mean" dir={dir}>{own(x.try, lang)}</p>
      </motion.section>
      <div className="cs-pick" dir="ltr">
        {pair.map(y => <button key={y.id} type="button" disabled={answered} onClick={() => pick(y)}
          className={!answered ? '' : y.id === x.id ? 'is-ok' : y.id === picked ? 'is-no' : 'is-off'}><Jp segs={wordOf(y)} /></button>)}
      </div>
      <div className="pg-told cs-why" role="status">{answered && <>
        <b className={right ? 'ok' : 'no'}>{right ? s.right : s.wrong}</b>
        <p dir={dir}><Mixed text={own(x.why, lang)} /></p></>}
      </div>
    </div>
    <div className="k-actionbar"><button className={`btn ${answered ? '' : 'cs-wait'}`} disabled={!answered} onClick={onNext}>{s.goOn}</button></div>
  </>
}
