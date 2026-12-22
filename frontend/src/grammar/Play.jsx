// A played grammar lesson: for each point a page with its last line missing (Manga.jsx), three examples to
// guess the rule from, the rule with its forms and a common mistake, one question, then the learner builds
// the missing line from tiles, and it ends the story. The scenes are in data/grammar/scenes.txt.
// onEnd({ right, missed }): whether each line was right at the first check. The place in the lesson is
// kept on this phone, so a long lesson can be left and taken up again at the same scene.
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

const STEPS = ['story', 'guess', 'rule', 'try', 'build', 'end']
const say = (x, key, lang) => x[`${key}_${lang === 'fa' ? 'fa' : 'en'}`]
const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)
const textOf = segs => segs.map(x => x[0]).join('')

function haptic(kind) {
  try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(kind) } catch { /* outside Telegram */ }
}

// Text with Japanese inside it: each Japanese part keeps its face and its place in a Persian line
const Mixed = ({ text }) => text.split(/([〜\u3040-\u30ff\u4e00-\u9fff]+)/)
  .map((t, i) => (i % 2 ? <bdi key={i} className="jp" lang="ja">{t}</bdi> : t))

const placeKey = id => `grammarPlay:${id}`
function savedPlace(id, points) {
  try {
    const x = JSON.parse(localStorage.getItem(placeKey(id)))
    const ids = [...x.right, ...x.missed]
    const fits = x.i > 0 && x.i < points.length && ids.length === x.i && points.slice(0, x.i).every(p => ids.includes(p.id))
    return fits ? x : null
  } catch { return null }
}
export function forgetPlace(id) { try { localStorage.removeItem(placeKey(id)) } catch { /* storage off */ } }

export default function Play({ id: lesson, points, onEnd, onStarted }) {
  const [from] = useState(() => savedPlace(lesson, points))
  const [i, setI] = useState(from?.i || 0)
  const [step, setStep] = useState(0)
  const score = useRef({ right: from?.right || [], missed: from?.missed || [] })
  useEffect(() => { preloadSprites('jump', 'oops', 'dance', 'search', 'wave') }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [i, step])
  const go = n => { onStarted(); setStep(n) }
  function next() {
    if (i === points.length - 1) return onEnd(score.current)
    try { localStorage.setItem(placeKey(lesson), JSON.stringify({ i: i + 1, ...score.current })) } catch { /* storage off */ }
    setI(i + 1); setStep(0)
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
  const words = s.kinds[x.kind]
  return (
    <div className="k-lesson p-scene">
      <div className="k-lesson-top">
        <button className="icon-btn small k-back" onClick={() => go(step - 1)} disabled={step === 0 || at === 'end'} aria-label={s.back}>
          <Icon name="chev" size={18} className="k-prev-ic" /></button>
        <div className="k-segs">{Array.from({ length: n }, (_, j) =>
          <i key={j} className={j < i || (j === i && at === 'end') ? 'on' : j === i ? 'half' : ''} style={{ '--p': `${10 + step * 18}%` }} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, n)}</span>
      </div>
      <div key={at} className="k-stage p-stage">
        {at === 'story' && <>
          <p className={`p-kind is-${x.kind}`}><span>{words.name}</span></p>
          <h1 className="p-title">{say(x, 'title', lang)}</h1>
          <p className="p-sub">{s.tapBubble}</p>
          <Manga scene={x} />
          <div className="k-actionbar"><button className="btn" onClick={() => go(1)}>{words.ask}</button></div>
        </>}
        {at === 'guess' && <Guess p={p} onDone={() => go(2)} />}
        {at === 'rule' && <Rule p={p} onDone={() => go(3)} />}
        {at === 'try' && <Try p={p} onDone={() => go(4)} />}
        {at === 'build' && <Build x={x} onChecked={onChecked} onDone={() => go(5)} />}
        {at === 'end' && <>
          <Manga scene={x} done />
          <h1 className="p-title p-end">{say(x, 'end', lang)}</h1>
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

// The grammar of a rule, with 〜 for what is around it: 〜たい, これ, 〜から〜まで
function label(segs) {
  let out = ''
  for (const [t,, m] of segs) {
    if (m === 1) out += t
    else if (!out.endsWith('〜')) out += '〜'
  }
  return out.length > 1 ? out.replace(/〜$/, '') : out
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
  const mark = label(x.rule[1].flat())
  return <>
    <h1 className="p-title">{s.lookWhatChanges}</h1>
    <p className="p-sub">{s.noExplanation}</p>
    <Pairs pairs={x.pairs} hidden={!found} />
    <div className="p-ask">
      <CatSprite name={found ? 'jump' : tried.length ? 'oops' : 'search'} once={found || tried.length > 0} key={tried.length} size={84} />
      <p role="status">{found ? s.youGotIt : tried.length ? s.lookAgain : <Mixed text={s.whatDoesItMean(mark)} />}</p>
    </div>
    <div className="choices">
      {options.map(o => <QuizQuestionButton key={o} text={x[lang === 'fa' ? 'guess_fa' : 'guess_en'][o]} disabled={found || tried.includes(o)}
        state={!tried.includes(o) ? 'idle' : o === 0 ? 'correct' : 'tried'} onClick={() => pick(o)} />)}
    </div>
    {found && <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.seeRule}</button></div>}
  </>
}

const RulePart = ({ line }) => <span className="mg-phrase">{line.flat().map(([t, r, m], i) => (
  m === 2 ? <s key={i}>{t}</s> : <Jp key={i} segs={[[t, r, m]]} />))}</span>

function Rule({ p, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const x = p.scene
  const dir = lang === 'fa' ? 'rtl' : 'ltr'
  return <>
    <h1 className="p-title">{s.theRule}</h1>
    <p className="p-rule jp" lang="ja" dir="ltr"><RulePart line={x.rule[0]} /> <span className="p-arrow" aria-hidden="true">→</span> <RulePart line={x.rule[1]} /></p>
    <p className="p-rule-text"><Mixed text={say(x, 'rule', lang)} /></p>
    <section className="p-block"><h2>{s.allForms}</h2>
      <ul className="p-forms">{x.forms.map((f, i) => <li key={i}><Phrases line={f.line} /><small dir={dir}>{own(f, lang)}</small></li>)}</ul></section>
    <section className="p-block"><h2>{s.commonMistake}</h2>
      <div className="p-mistake">
        <p className="is-no"><Icon name="x" size={18} /><Phrases line={x.mistake.wrong} /></p>
        <p className="is-ok"><Icon name="check" size={18} /><Phrases line={x.mistake.right} /></p>
        <p dir={dir}><Mixed text={own(x.mistake, lang)} /></p>
      </div></section>
    <section className="p-block"><h2>{s.examples}</h2>
      <ul className="p-forms">{p.examples.map(e => <li key={e.jp}><Jp segs={e.segs} /><small dir={dir}>{own(e, lang)}</small></li>)}</ul></section>
    <button type="button" className="btn-text p-more" onClick={() => openPoint(p, lang)}>{s.moreAbout}</button>
    <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.tryIt}</button></div>
  </>
}

// One question before building: the point in another sentence. It isn't scored.
function Try({ p, onDone }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [q] = useState(() => p.questions[Math.floor(Math.random() * p.questions.length)])
  const options = useMemo(() => shuffle(q.options.map((segs, i) => ({ segs, ok: i === 0 }))), [q])      // the first one is right
  const [picked, setPicked] = useState(null)
  const answered = picked != null, right = answered && options[picked].ok
  function pick(j) {
    if (answered) return
    setPicked(j); haptic(options[j].ok ? 'success' : 'error')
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
    {answered && <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.kinds[p.scene.kind].build}</button></div>}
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
    <p className="p-goal"><small>{s.kinds[x.kind].goal}</small>{own(x.last, lang)}</p>
    <div className={`p-line is-${state || 'open'}`} dir="ltr" aria-label={s.yourLine} role="group">
      {!line.length && <span className="p-line-hint" dir="auto">{s.tapTiles}</span>}
      {line.map(k => <button type="button" key={k} disabled={state === 'right'}
        className={`p-tile ${state === 'wrong' && extra && tiles[k].text === textOf(extra.tile) ? 'is-bad' : ''}`}
        onClick={() => change(l => l.filter(j => j !== k))}><Jp segs={tiles[k].segs} /></button>)}
    </div>
    {state && <div className={`feedback p-feedback ${state === 'right' ? 'is-ok' : 'is-no'}`} role="status">
      <CatSprite name={state === 'right' ? 'dance' : 'oops'} size={78} once />
      <div><b className={state === 'right' ? 'ok' : 'no'}>{state === 'right' ? s.perfect : s.soClose}</b>
        <span><Mixed text={state === 'right' ? s.kinds[x.kind].gave : hint} /></span></div>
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
