// A grammar lesson to read and hear: one page per point, nothing to tap through. A sentence is laid over the
// learner's own language, piece by piece; then the rule, sentences from easy to hard that can all be heard with
// one tap, a common mistake, and one question at the foot. A right answer turns the page.
// Content: "map" lines in data/grammar/practice.txt. onEnd({ right, missed }) as in Play.jsx.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n'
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

const TURN = 1500                                           // ms to enjoy a right answer before the page turns

export default function Page({ id: lesson, points, onEnd, onStarted }) {
  const [from] = useState(() => savedPlace(lesson, points))
  const [i, setI] = useState(from?.i || 0)
  const score = useRef({ right: from?.right || [], missed: from?.missed || [] })
  useEffect(() => { window.scrollTo(0, 0) }, [i])
  function checked(ok) {                                    // the first answer counts, also when the page is read again
    const { right, missed } = score.current, id = points[i].id
    if (!right.includes(id) && !missed.includes(id)) (ok ? right : missed).push(id)
    onStarted()
  }
  function next() {
    if (i === points.length - 1) return onEnd(score.current)
    keepPlace(lesson, i + 1, score.current)
    setI(i + 1)
  }
  return <Sheet key={points[i].id} p={points[i]} i={i} n={points.length} onBack={() => setI(i - 1)} onChecked={checked} onNext={next} />
}

function Sheet({ p, i, n, onBack, onChecked, onNext }) {
  const { lang, num, ratio } = useT()
  const s = GS[lang] || GS.en
  const dir = lang === 'fa' ? 'rtl' : 'ltr'
  const x = p.practice
  const lines = useMemo(() => [x.map, ...p.examples], [p])  // what can be heard: the first sentence is place 0
  const { now, can, play, stop } = useVoice()
  const list = useRef(null)
  const all = useRef(false)                                 // reading them all: the page follows the voice
  useEffect(() => {
    if (!now || !all.current) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    list.current?.querySelector(`[data-k="${now}"]`)?.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
  }, [now])
  const hear = k => { haptic('tap'); all.current = false; if (now === k) stop(); else play(lines, k, k) }
  const hearAll = () => { haptic('tap'); if (now) return stop(); all.current = true; play(lines, 1) }

  return (
    <div className="k-lesson pg">
      <div className="k-lesson-top">
        <button className="icon-btn small k-back" onClick={onBack} disabled={i === 0} aria-label={s.back}>
          <Icon name="chev" size={18} className="k-prev-ic" /></button>
        <div className="k-segs">{Array.from({ length: n }, (_, j) => <i key={j} className={j <= i ? 'on' : ''} />)}</div>
        <span className="k-lesson-of">{ratio(i + 1, n)}</span>
      </div>

      <header className="g-head">
        <h1 className="jp" lang="ja" dir="ltr">{patternOf(p, lang)}</h1>
        <p dir={dir}>{meaning(p, lang)}</p>
      </header>

      <SideBySide m={x.map} lang={lang} dir={dir} on={now === 0} onHear={can ? () => hear(0) : null} label={s.hear} />
      <p className="pg-rule" dir={dir}><Mixed text={own({ en: x.rule_en, fa: x.rule_fa }, lang)} /></p>

      <section>
        <div className="pg-bar">
          <h2>{s.fromEasy}</h2>
          {can && <button type="button" className="pg-all" onClick={hearAll} aria-pressed={!!now}>
            <Icon name={now ? 'x' : 'sound'} size={18} />{now ? s.stop : s.hearAll(num(p.examples.length))}</button>}
        </div>
        <ul className="pg-list" ref={list}>
          {p.examples.map((e, j) => (
            <li key={e.jp} data-k={j + 1} className={`is-${e.step} ${now === j + 1 ? 'is-now' : ''}`}>
              <div><Jp segs={e.segs} /><small dir={dir}>{own(e, lang)}</small><Source x={e.source} /></div>
              {can && <button type="button" className="icon-btn small" onClick={() => hear(j + 1)} aria-label={s.hear}><Icon name="sound" size={18} /></button>}
            </li>))}
        </ul>
      </section>

      <section className="pg-care">
        <h2>{s.commonMistake}</h2>
        <p className="is-no" dir="ltr"><Icon name="x" size={18} /><span><Phrases line={x.mistake.wrong} /></span></p>
        <p className="is-ok" dir="ltr"><Icon name="check" size={18} /><span><Phrases line={x.mistake.right} /></span></p>
        <small dir={dir}><Mixed text={own(x.mistake, lang)} /></small>
      </section>

      <Ask p={p} last={i === n - 1} onPicked={ok => { stop(); onChecked(ok) }} onNext={onNext} />
    </div>
  )
}

// The sentence in pieces, each over its own word in the learner's language; the same colours in the translation
// show how the order differs.
function SideBySide({ m, lang, dir, on, onHear, label }) {
  const l = lang === 'fa' ? 'fa' : 'en'
  const said = m[`said_${l}`], tags = Object.fromEntries(m[`tags_${l}`] || [])
  const word = Object.fromEntries(said)
  let n = 0
  const colour = m.pieces.map((segs, j) => (segs.some(x => x[2] === 1) ? 'is-g' : tags[j + 1] ? '' : `is-c${n++}`))
  return (
    <section className={`pg-map ${on ? 'is-now' : ''}`}>
      <div className="pg-pieces" dir="ltr">
        {m.pieces.map((segs, j) => <span key={j} className={`pg-piece ${colour[j]}`}>
          <Jp segs={segs.map(([t, r]) => [t, r, 0])} />
          <small dir={dir} className={tags[j + 1] ? 'is-tag' : ''}>{tags[j + 1] || word[j + 1].replace(/[.。]$/, '')}</small></span>)}
      </div>
      <p className="pg-said" dir={dir}>{said.map(([k, t], j) => <span key={j}>{j > 0 && !/^[’?؟]/.test(t) ? ' ' : ''}<b className={colour[k - 1]}>{t}</b></span>)}</p>
      <p className="pg-order" dir={dir}><Mixed text={m[`order_${l}`]} /></p>
      {onHear && <button type="button" className="icon-btn small pg-hear" onClick={onHear} aria-label={label}><Icon name="sound" size={18} /></button>}
    </section>
  )
}

function Ask({ p, last, onPicked, onNext }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [q] = useState(() => p.questions[Math.floor(Math.random() * p.questions.length)])
  const options = useMemo(() => shuffle(q.options.map((segs, i) => ({ segs, ok: i === 0 }))), [q])      // the first one is right
  const [picked, setPicked] = useState(null)
  const answered = picked != null, right = answered && options[picked].ok
  const end = useRef(null)
  const turn = useRef(onNext)
  turn.current = onNext
  useEffect(() => {
    if (!answered) return
    if (!right) { end.current?.scrollIntoView({ block: 'end' }); return }
    const t = setTimeout(() => turn.current(), TURN)
    return () => clearTimeout(t)
  }, [answered, right])
  function pick(j) {
    if (answered) return
    setPicked(j); onPicked(options[j].ok); haptic(options[j].ok ? 'success' : 'error')
  }
  const x = p.practice
  const short = q.options.every(segs => segs.map(t => t[0]).join('').length <= 4)       // two next to each other
  return (
    <section className="pg-ask">
      <h2>{s.yourTurn}</h2>
      <div className="k-q-sentence"><Jp segs={q.segs} blank={!answered} />
        <small className="g-tr" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(q, lang)}</small></div>
      <div className={`choices ${short ? 'is-short' : ''}`}>
        {options.map((o, j) => <QuizQuestionButton key={j} jp disabled={answered} text={<Jp segs={o.segs} />}
          state={!answered ? 'idle' : o.ok ? (j === picked ? 'correct' : 'reveal') : j === picked ? 'wrong' : 'idle'} onClick={() => pick(j)} />)}
      </div>
      {answered && <div className={`feedback ${right ? 'is-ok' : 'is-no'}`} role="status">
        <b className={right ? 'ok' : 'no'}>{right ? s.right : s.wrong}</b>
        {!right && <p><Mixed text={own({ en: x.rule_en, fa: x.rule_fa }, lang)} /></p>}
      </div>}
      {answered && !right && <button className="btn" onClick={onNext}>{last ? s.finishLesson : s.nextPoint}</button>}
      <i ref={end} />
    </section>
  )
}
