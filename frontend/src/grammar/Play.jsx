// A played grammar lesson: for each point a manga page, three examples to guess the rule from, the rule,
// then the learner builds the cat's line from tiles, and that line ends the story. The scenes are in
// data/grammar/scenes.txt. onEnd({ right, missed }): whether each line was right at the first check.
import { useMemo, useRef, useState, useEffect } from 'react'
import { useT } from '../i18n'
import Icon from '../Icon'
import CatSprite, { preloadSprites } from '../CatSprite'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { shuffle } from '../kana/quiz'
import Jp from './Jp'
import Manga, { Phrases } from './Manga'
import { openPoint } from './Point'
import { GS } from './strings'
import './play.css'

const STEPS = ['story', 'guess', 'rule', 'build', 'end']
const say = (x, key, lang) => x[`${key}_${lang === 'fa' ? 'fa' : 'en'}`]
const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)
const textOf = segs => segs.map(x => x[0]).join('')

function haptic(kind) {
  try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(kind) } catch { /* outside Telegram */ }
}

// Text with Japanese inside it: each Japanese part keeps its face and its place in a Persian line
const Mixed = ({ text }) => text.split(/([〜\u3040-\u30ff\u4e00-\u9fff]+)/)
  .map((t, i) => (i % 2 ? <bdi key={i} className="jp" lang="ja">{t}</bdi> : t))

export default function Play({ points, onEnd, onStarted }) {
  const [i, setI] = useState(0)
  const [step, setStep] = useState(0)
  const score = useRef({ right: [], missed: [] })
  useEffect(() => { preloadSprites('jump', 'oops', 'dance', 'search', 'wave') }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [i, step])
  const go = n => { onStarted(); setStep(n) }
  function next() {
    if (i < points.length - 1) { setI(i + 1); setStep(0) } else onEnd(score.current)
  }
  // only the first check of a line counts, even when the learner goes back to the rule and builds it again
  function checked(ok) {
    const { right, missed } = score.current, id = points[i].id
    if (!right.includes(id) && !missed.includes(id)) (ok ? right : missed).push(id)
  }
  return <Scene key={points[i].id} p={points[i]} i={i} n={points.length} step={step} go={go} onNext={next}
    onChecked={checked} />
}

function Scene({ p, i, n, step, go, onNext, onChecked }) {
  const { lang, ratio } = useT()
  const s = GS[lang] || GS.en
  const x = p.scene
  const at = STEPS[step]
  return (
    <div className="k-lesson p-scene">
      <div className="k-lesson-top">
        <button className="icon-btn small k-back" onClick={() => go(step - 1)} disabled={step === 0 || at === 'end'} aria-label={s.back}>
          <Icon name="chev" size={18} className="k-prev-ic" /></button>
        <div className="k-segs">{Array.from({ length: n }, (_, j) =>
          <i key={j} className={j < i || (j === i && at === 'end') ? 'on' : j === i ? 'half' : ''} style={{ '--p': `${10 + step * 22}%` }} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, n)}</span>
      </div>
      <div key={at} className="k-stage p-stage">
        {at === 'story' && <>
          <h1 className="p-title">{say(x, 'title', lang)}</h1>
          <p className="p-sub">{s.tapBubble}</p>
          <Manga scene={x} />
          <div className="k-actionbar"><button className="btn" onClick={() => go(1)}>{s.whatWillItSay}</button></div>
        </>}
        {at === 'guess' && <Guess p={p} onDone={() => go(2)} />}
        {at === 'rule' && <Rule p={p} onDone={() => go(3)} />}
        {at === 'build' && <Build x={x} onChecked={onChecked} onDone={() => go(4)} />}
        {at === 'end' && <>
          <h1 className="p-title">{say(x, 'end', lang)}</h1>
          <Manga scene={x} done />
          <div className="k-actionbar"><button className="btn" onClick={onNext}>{i < n - 1 ? s.nextScene : s.finishLesson}</button></div>
        </>}
      </div>
    </div>
  )
}

// word → the word with the grammar; what it means stays hidden while guessing
function Pairs({ pairs, hidden }) {
  const { lang } = useT()
  const dir = lang === 'fa' ? 'rtl' : 'ltr'
  return (
    <div className="p-pairs">
      {pairs.map((q, i) => (
        <div key={i} className="p-pair" dir="ltr">
          <div><Phrases line={q.from.line} /><small dir={dir}>{own(q.from, lang)}</small></div>
          <span className="p-arrow" aria-hidden="true">→</span>
          <div><Phrases line={q.to.line} /><small dir={dir}>{hidden ? (lang === 'fa' ? '؟' : '?') : own(q.to, lang)}</small></div>
        </div>
      ))}
    </div>
  )
}

function Guess({ p, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const x = p.scene
  const options = useMemo(() => shuffle([0, 1, 2]), [])     // 0 is the right one
  const [tried, setTried] = useState([])
  const found = tried.includes(0)
  function pick(o) {
    if (found || tried.includes(o)) return
    setTried([...tried, o]); haptic(o === 0 ? 'success' : 'error')
  }
  const mark = x.rule[1].flat().filter(t => t[2] === 1).map(t => t[0]).join('')
  return <>
    <h1 className="p-title">{s.lookWhatChanges}</h1>
    <p className="p-sub">{s.noExplanation}</p>
    <Pairs pairs={x.pairs} hidden={!found} />
    <div className="p-ask">
      <CatSprite name={found ? 'jump' : tried.length ? 'oops' : 'search'} once={found || tried.length > 0} key={tried.length} size={84} />
      <p role="status">{found ? s.youGotIt : tried.length ? s.lookAgain : <Mixed text={s.whatDoesItMean(`〜${mark}`)} />}</p>
    </div>
    <div className="choices">
      {options.map(o => <QuizQuestionButton key={o} text={x[lang === 'fa' ? 'guess_fa' : 'guess_en'][o]} disabled={found || tried.includes(o)}
        state={!tried.includes(o) ? 'idle' : o === 0 ? 'correct' : 'tried'} onClick={() => pick(o)} />)}
    </div>
    {found && <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.seeRule}</button></div>}
  </>
}

const RulePart = ({ line }) => line.flat().map(([t, r, m], i) => (
  m === 2 ? <s key={i}>{t}</s> : <Jp key={i} segs={[[t, r, m]]} />))

function Rule({ p, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const x = p.scene
  return <>
    <h1 className="p-title">{s.theRule}</h1>
    <p className="p-rule jp" lang="ja" dir="ltr"><RulePart line={x.rule[0]} /> <span className="p-arrow" aria-hidden="true">→</span> <RulePart line={x.rule[1]} /></p>
    <p className="p-rule-text"><Mixed text={say(x, 'rule', lang)} /></p>
    <Pairs pairs={x.pairs} />
    <button type="button" className="btn-text p-more" onClick={() => openPoint(p, lang)}>{s.moreAbout}</button>
    <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.buildAnswer}</button></div>
  </>
}

// Tiles to tap into a line. A tile in the line is taken out again with a tap.
function Build({ x, onChecked, onDone }) {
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
  const asked = x.panels[2]
  return <>
    <div className="p-asked" dir="ltr">
      <CatSprite name={asked.sprite} frame={asked.frame} size={76} className={`is-${asked.who}`} />
      <div><Phrases line={asked.line} /><small dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(asked, lang)}</small></div>
    </div>
    <p className="p-goal"><small>{s.catSays}</small>{own(x.last, lang)}</p>
    <div className={`p-line is-${state || 'open'}`} dir="ltr" aria-label={s.yourLine} role="group">
      {!line.length && <span className="p-line-hint" dir="auto">{s.tapTiles}</span>}
      {line.map(k => <button type="button" key={k} disabled={state === 'right'}
        className={`p-tile ${state === 'wrong' && extra && tiles[k].text === textOf(extra.tile) ? 'is-bad' : ''}`}
        onClick={() => change(l => l.filter(j => j !== k))}><Jp segs={tiles[k].segs} /></button>)}
    </div>
    {state && <div className={`feedback p-feedback ${state === 'right' ? 'is-ok' : 'is-no'}`} role="status">
      <CatSprite name={state === 'right' ? 'dance' : 'oops'} size={78} once />
      <div><b className={state === 'right' ? 'ok' : 'no'}>{state === 'right' ? s.perfect : s.soClose}</b>
        <span><Mixed text={state === 'right' ? s.gaveLine : hint} /></span></div>
    </div>}
    {state !== 'right' && <div className="p-bank" dir="ltr">
      {tiles.map((t, k) => <button type="button" key={k} className={`p-tile ${line.includes(k) ? 'is-used' : ''}`}
        disabled={line.includes(k)} onClick={() => change(l => [...l, k])}><Jp segs={t.segs} /></button>)}
    </div>}
    <div className="k-actionbar">
      {state === 'right' ? <button className="btn" onClick={onDone}>{s.seeEnd}</button>
        : <button className="btn" disabled={!line.length || state === 'wrong'} onClick={check}>{s.checkLine}</button>}
    </div>
  </>
}
