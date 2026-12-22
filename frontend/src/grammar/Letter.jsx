// A level's lessons as one letter that fills in as they are finished: the grammar of the next lesson is missing from
// its part, and the parts after it are still too faint to read. A tap on known grammar opens its page, a tap on a part
// brings up its lesson at the foot. Text: data/grammar/letters.
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { lookUp } from '../lookup'
import Icon from '../Icon'
import { ExtraDot } from './Point'
import { haptic } from './Teach'
import { GS, patternOf, titleOf } from './strings'
import { useVoice } from './voice'
import './letter.css'

const seen = {}                                             // {level: the parts written at the last visit}: a new one writes itself in

export default function Letter({ level, next, go }) {
  const { lang, num } = useT()
  const s = GS[lang] || GS.en
  const { letter, lessons } = level
  const written = lessons.filter(L => L.best != null).map(L => L.id)
  const [fresh, setFresh] = useState([])                     // parts learned since the last visit
  const here = lessons.some(L => L.id === next) ? next : null
  const [at, setAt] = useState(here || lessons[0].id)       // the part at the foot of the screen
  const voice = useVoice()
  const paper = useRef(null)
  useEffect(() => {                                         // runs again when the result of a lesson arrives
    const now = seen[level.level] ? written.filter(id => !seen[level.level].includes(id)) : []
    seen[level.level] = written
    const to = now[0] || at
    if (now.length) { setFresh(now); setAt(to) }
    paper.current.querySelector(`[data-part="${to}"]`)?.scrollIntoView({ block: 'center' })
  }, [written.length])
  const L = lessons.find(x => x.id === at)
  const known = written.includes(at)
  const part = letter.parts[at]
  const pick = id => { if (id !== at) { haptic('tap'); voice.stop(); setAt(id) } }

  return (
    <div className="lt">
      <header className="lt-top">
        <h1>{lang === 'fa' ? letter.title_fa : letter.title_en}</h1>
        <span>{written.length === lessons.length ? s.letterDone : s.written(num(written.length), num(lessons.length))}</span>
      </header>
      <div className="lt-paper" ref={paper}>
        {lessons.map(x => <Part key={x.id} lesson={x} segs={letter.parts[x.id].segs} on={x.id === at} fresh={fresh.includes(x.id)}
          look={written.includes(x.id) ? 'known' : x.id === at || x.id === next ? 'next' : 'faint'} onPick={() => pick(x.id)} />)}
      </div>
      <div className="k-actionbar lt-foot">
        <div className="lt-about">
          <div>
            <b>{titleOf(L, lang)}{L.extra && <ExtraDot />}</b>
            <p dir={lang === 'fa' ? 'rtl' : 'ltr'}>{known ? (lang === 'fa' ? part.fa : part.en) : s.letterHint}</p>
          </div>
          {known && voice.can && <button type="button" className={`icon-btn ${voice.now === 0 ? 'is-on' : ''}`} aria-label={s.hear}
            onClick={() => { haptic('tap'); voice.play([{ jp: part.segs.map(x => x[0]).join('') }]) }}><Icon name="sound" size={20} /></button>}
        </div>
        {here && (at === here || fresh.includes(at)) ? <button className="btn" onClick={() => go(here)}>{s.writeNext}</button>
          : <button className={known ? 'btn-plain' : 'btn'} onClick={() => go(at)}>{known ? s.readAgain : s.writePart}</button>}
      </div>
    </div>
  )
}

function Part({ lesson, segs, look, on, fresh, onPick }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const text = ([t, r], i) => (r ? <ruby key={i}>{t}<rt>{r}</rt></ruby> : <span key={i}>{t}</span>)
  if (look === 'faint') return <button type="button" className="lt-part is-faint" data-part={lesson.id} onClick={onPick} aria-label={titleOf(lesson, lang)}>
    <span className="jp" lang="ja" dir="ltr" aria-hidden="true">{segs.map(text)}</span></button>
  const point = id => lesson.points.find(p => p.id === id)
  function open(e, id) {
    e.stopPropagation(); haptic('tap')
    lookUp({ kind: 'grammar', id, label: patternOf(point(id), lang) })
  }
  return (
    <p className={`lt-part jp is-${look} ${on ? 'is-on' : ''} ${fresh ? 'is-fresh' : ''}`} lang="ja" dir="ltr" data-part={lesson.id} onClick={onPick}>
      {segs.map((x, i) => (!x[2] ? text(x, i)
        : look === 'known' ? <button key={i} type="button" className="lt-g" style={{ '--i': i }} onClick={e => { onPick(); open(e, x[2]) }}>{text(x, i)}</button>
          : <span key={i} className="lt-gap" role="img" aria-label={s.gap}><span aria-hidden="true">{text(x, i)}</span></span>))}
    </p>
  )
}
