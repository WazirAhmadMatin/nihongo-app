// The teaching half of a grammar lesson, one small thing to do on each screen: drop the grammar into a word and
// see its meaning change, pick a meaning and see the form, fix a common mistake, then read sentences one by one
// from easy to hard with the meaning covered. Nothing here is scored; the questions come after (Play.jsx).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n'
import Icon from '../Icon'
import Jp from './Jp'
import { Source } from './Examples'
import { openPoint } from './Point'
import { GS, meaning, patternOf } from './strings'
import './play.css'

export const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)
const say = (x, key, lang) => x[`${key}_${lang === 'fa' ? 'fa' : 'en'}`]
const useS = () => { const { lang } = useT(); return [GS[lang] || GS.en, lang, lang === 'fa' ? 'rtl' : 'ltr'] }

export function haptic(kind) {
  const h = window.Telegram?.WebApp?.HapticFeedback
  try { kind === 'tap' ? h?.impactOccurred?.('light') : h?.notificationOccurred?.(kind) } catch { /* outside Telegram */ }
}

// The phrases of a line; a line may break between them, never inside one
export const Phrases = ({ line }) => line.map((segs, i) => <span key={i} className="p-phrase"><Jp segs={segs} /></span>)

// Text with Japanese inside it: each Japanese part keeps its face and its place in a Persian line
export const Mixed = ({ text }) => text.split(/([〜\u3040-\u30ff\u4e00-\u9fff]+)/)
  .map((t, i) => (i % 2 ? <bdi key={i} className="jp" lang="ja">{t}</bdi> : t))

// The grammar of a line, with 〜 for what is around it: 〜たい, これ, 〜から〜まで
export function label(segs) {
  let out = ''
  for (const [t,, m] of segs) {
    if (m === 1) out += t
    else if (!out.endsWith('〜')) out += '〜'
  }
  return out.length > 1 ? out.replace(/〜$/, '') : out
}

const RulePart = ({ line }) => <span className="p-phrase">{line.flat().map(([t, r, m], i) => (
  m === 2 ? <s key={i}>{t}</s> : <Jp key={i} segs={[[t, r, m]]} />))}</span>

// The word on its card. It is drawn again, with a small pop, each time `id` changes.
const Card = ({ id, line, text, dir, className = '' }) => (
  <div className={`p-card ${className}`} aria-live="polite">
    <div key={id} className="p-card-in"><p dir="ltr"><Phrases line={line} /></p><small dir={dir}>{text}</small></div>
  </div>
)

const Dots = ({ n, at }) => <div className="p-dots" aria-hidden="true">{Array.from({ length: n }, (_, j) => <i key={j} className={j <= at ? 'on' : ''} />)}</div>

export function See({ p, onDone }) {
  const [s, lang, dir] = useS()
  const x = p.practice
  const [k, setK] = useState(0)
  const [on, setOn] = useState(false)
  const [rule, setRule] = useState(false)                  // all the words are made: the rule is told
  const last = k === x.pairs.length - 1
  const q = x.pairs[k], now = on ? q.to : q.from
  const end = useRef(null)
  useEffect(() => { if (rule) end.current?.scrollIntoView({ block: 'nearest' }) }, [rule])
  function tap() { haptic('tap'); setOn(!on); if (last) setRule(true) }
  return <>
    <header className="g-head">
      <h1 className="jp" lang="ja" dir="ltr">{patternOf(p, lang)}</h1>
      <p dir={dir}>{meaning(p, lang)}</p>
    </header>
    <Card id={`${k}${on}`} line={now.line} text={own(now, lang)} dir={dir} className={on ? 'is-on' : ''} />
    <div className="p-drop">
      <button type="button" className="p-tile p-grammar" aria-pressed={on} onClick={tap}><span className="jp" lang="ja" dir="ltr">{label(q.to.line.flat())}</span></button>
      {!rule && <p>{on ? s.tapAgain : s.tapToAdd}</p>}
    </div>
    {rule ? <section className="p-told" ref={end}>
      <h2>{s.theRule}</h2>
      <p className="p-rule jp" lang="ja" dir="ltr"><RulePart line={x.rule[0]} /> <span className="p-arrow" aria-hidden="true">→</span> <RulePart line={x.rule[1]} /></p>
      <p className="p-rule-text"><Mixed text={say(x, 'rule', lang)} /></p>
      <button type="button" className="btn-text p-more" onClick={() => openPoint(p, lang)}>{s.moreAbout}</button>
    </section> : <Dots n={x.pairs.length} at={k} />}
    {rule ? <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.seeForms}</button></div>
      : on && <div className="k-actionbar"><button className="btn" onClick={() => { setK(k + 1); setOn(false) }}>{s.nextWord}</button></div>}
  </>
}

// What the forms don't share is marked: 食べたい{です} 食べた{くないです}
function marked(forms) {
  const texts = forms.map(f => f.line.flat().map(x => x[0]).join(''))
  let same = 0
  while (texts.every(t => same < t.length - 1 && t[same] === texts[0][same])) same += 1
  return forms.map(f => {
    let pos = 0
    return f.line.map(segs => segs.flatMap(([t, r]) => {
      const cut = Math.max(0, Math.min(t.length, same - pos))
      pos += t.length
      if (!same || r) return [[t, r, same > 0 && cut < t.length ? 1 : 0]]
      return [[t.slice(0, cut), '', 0], [t.slice(cut), '', 1]].filter(x => x[0])
    }))
  })
}

export function Forms({ p, onDone }) {
  const [s, lang, dir] = useS()
  const { forms } = p.practice
  const lines = useMemo(() => marked(forms), [forms])
  const [k, setK] = useState(0)
  const [seen, setSeen] = useState([0])
  function pick(j) { haptic('tap'); setK(j); setSeen(list => (list.includes(j) ? list : [...list, j])) }
  return <>
    <h1 className="p-title">{s.allForms}</h1>
    <Card id={k} line={lines[k]} text={own(forms[k], lang)} dir={dir} className="is-on is-long" />
    <p className="p-hint">{s.tapMeaning}</p>
    <div className="p-picks">
      {forms.map((f, j) => <button type="button" key={j} aria-pressed={j === k} dir={dir} onClick={() => pick(j)}>
        <span>{own(f, lang)}</span>{seen.includes(j) && <Icon name="check" size={16} />}</button>)}
    </div>
    <div className="k-actionbar"><button className="btn" onClick={onDone}>{s.next}</button></div>
  </>
}

export function Careful({ p, onDone }) {
  const [s, lang, dir] = useS()
  const x = p.practice.mistake
  const [fixed, setFixed] = useState(false)
  return <>
    <h1 className="p-title">{s.commonMistake}</h1>
    <div className={`p-card p-fix ${fixed ? 'is-fixed' : ''}`} aria-live="polite">
      <p className="is-no"><Icon name="x" size={20} /><span><Phrases line={x.wrong} /></span></p>
      {fixed && <p className="is-ok"><Icon name="check" size={20} /><span><Phrases line={x.right} /></span></p>}
    </div>
    <p className="p-rule-text" dir={dir}>{fixed ? <Mixed text={own(x, lang)} /> : s.whatIsWrong}</p>
    <div className="k-actionbar">{fixed ? <button className="btn" onClick={onDone}>{s.seeExamples}</button>
      : <button className="btn" onClick={() => { haptic('success'); setFixed(true) }}>{s.fixIt}</button>}</div>
  </>
}

// A point's sentences, one at a time. next: the words on the button after the last one.
export function Deck({ items, onDone, next }) {
  const [s, lang, dir] = useS()
  const { ratio } = useT()
  const [k, setK] = useState(0)
  const [open, setOpen] = useState(false)
  const x = items[k], last = k === items.length - 1
  const go = j => { setK(j); setOpen(j < k) }
  const show = () => { haptic('tap'); setOpen(true) }
  return <>
    <div key={k} className={`p-card p-sentence is-${x.step}`}>
      <div className="p-deck-top">
        <button type="button" className="icon-btn small" onClick={() => go(k - 1)} disabled={k === 0} aria-label={s.prevSentence}>
          <Icon name="chev" size={16} className="k-prev-ic" /></button>
        <span className="p-step">{s.steps[x.step]}</span>
        <span className="k-lesson-of">{ratio(k + 1, items.length)}</span>
      </div>
      <p dir="ltr"><Jp segs={x.segs} /></p>
      {open ? <small dir={dir} role="status">{own(x, lang)}</small>
        : <button type="button" className="p-cover" onClick={show}>{s.guessFirst}</button>}
      {x.source && <Source x={x.source} />}
    </div>
    {!last && <button type="button" className="btn-text p-more" onClick={onDone}>{next}</button>}
    <div className="k-actionbar">
      {!open ? <button className="btn" onClick={show}>{s.showMeaning}</button>
        : <button className="btn" onClick={() => (last ? onDone() : go(k + 1))}>{last ? next : s.nextSentence}</button>}
    </div>
  </>
}
