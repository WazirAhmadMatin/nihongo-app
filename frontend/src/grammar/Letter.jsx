// A level's lessons as one letter that fills in as they are finished. Each part is a numbered lesson: the grammar of the
// next one is missing from its part, and the text of the parts after it is still too faint to read. A tap on known grammar opens its page, a tap on a part
// brings up its lesson at the foot. Text: data/grammar/letters.
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { lookUp } from '../lookup'
import Icon from '../Icon'
import { ExtraDot } from './Point'
import { haptic } from './Teach'
import { GS, patternOf, titleOf } from './strings'
import { useVoice } from './voice'
import { useVoiceGlow } from '../fx/spark'
import { useMist } from '../fx/useMist'
import './letter.css'

const seen = {}                                             // {level: the parts written at the last visit}: a new one writes itself in

export default function Letter({ level, go }) {
  const { lang, num } = useT()
  const s = GS[lang] || GS.en
  const { letter, lessons } = level
  const written = lessons.filter(L => L.best != null).map(L => L.id)
  const [fresh, setFresh] = useState([])                     // parts learned since the last visit
  const here = lessons.find(L => L.best == null)?.id        // the lesson to do next
  const [at, setAt] = useState(here || lessons[0].id)       // the part at the foot of the screen
  const voice = useVoice()
  const wave = useVoiceGlow(voice.now === 0)
  const paper = useRef(null)
  useEffect(() => {                                         // runs again when the result of a lesson arrives
    const now = seen[level.level] ? written.filter(id => !seen[level.level].includes(id)) : []
    seen[level.level] = written
    if (!now.length) return                                 // the page opens at its top, where the letter is explained
    setFresh(now); setAt(now[0])
    paper.current.querySelector(`[data-part="${now[0]}"]`)?.scrollIntoView({ block: 'center' })
  }, [written.length])
  // On strong phones the faint text drifts, and settles in the part that has just opened
  const before = useRef(seen[level.level]?.length ?? written.length)
  useMist(paper, written.length, root => {
    const opened = written.length > before.current ? here : null
    before.current = written.length
    return [...root.querySelectorAll('.lt-part')].map(host => ({ host, settles: host.dataset.part === opened }))
      .filter(x => x.settles || x.host.classList.contains('is-faint'))
  })
  const noOf = id => lessons.findIndex(x => x.id === id) + 1
  const known = written.includes(at)
  const part = letter.parts[at]
  const pick = id => { if (id !== at) { haptic('tap'); voice.stop(); setAt(id) } }

  return (
    <div className="lt">
      <header className="lt-top">
        <h1>{lang === 'fa' ? letter.title_fa : letter.title_en}</h1>
        <p>{written.length === lessons.length ? s.letterDone : lang === 'fa' ? letter.about_fa : letter.about_en}</p>
        <div className="lt-count"><i aria-hidden="true"><i style={{ width: `${100 * written.length / lessons.length}%` }} /></i>
          <span>{s.progress(num(written.length), num(lessons.length))}</span></div>
      </header>
      <div className="lt-paper" ref={paper}>
        {lessons.map((x, i) => <Part key={x.id} lesson={x} no={i + 1} segs={letter.parts[x.id].segs} on={x.id === at} fresh={fresh.includes(x.id)}
          look={written.includes(x.id) ? 'known' : x.id === here ? 'next' : 'faint'} onPick={() => pick(x.id)} />)}
      </div>
      <div className="k-actionbar lt-foot">
        {known && <div className="lt-about">
          <p dir={lang === 'fa' ? 'rtl' : 'ltr'}>{lang === 'fa' ? part.fa : part.en}</p>
          {voice.can && <button ref={wave} type="button" className={`icon-btn ${voice.now === 0 ? 'is-on' : ''}`} aria-label={s.hear}
            onClick={() => { haptic('tap'); voice.play([{ snd: part.snd, jp: part.segs.map(x => x[0]).join('') }]) }}><Icon name="sound" size={20} /></button>}
        </div>}
        {here && (at === here || fresh.includes(at)) ? <button className="btn" onClick={() => go(here)}>{s.startNo(num(noOf(here)))}</button>
          : <button className={known ? 'btn-plain' : 'btn'} onClick={() => go(at)}>{(known ? s.againNo : s.startNo)(num(noOf(at)))}</button>}
      </div>
    </div>
  )
}

function Part({ lesson, no, segs, look, on, fresh, onPick }) {
  const { lang, num } = useT()
  const s = GS[lang] || GS.en
  const text = ([t, r], i) => (r ? <ruby key={i}>{t}<rt>{r}</rt></ruby> : <span key={i}>{t}</span>)
  const point = id => lesson.points.find(p => p.id === id)
  function open(e, id) {
    e.stopPropagation(); haptic('tap')
    lookUp({ kind: 'grammar', id, label: patternOf(point(id), lang) })
  }
  // the grammar is a span, not a button: a button is one block to the line breaker, so a line could open with 。
  return (
    <section className={`lt-part is-${look} ${on ? 'is-on' : ''} ${fresh ? 'is-fresh' : ''}`} data-part={lesson.id} onClick={onPick}>
      <button type="button" className="lt-head" aria-pressed={on}>
        <i className="lt-no">{look === 'known' ? <Icon name="check" size={16} /> : num(no)}</i>
        <span><small>{s.lesson(num(no))}{look !== 'faint' && ` · ${look === 'known' ? s.isDone : s.upNext}`}</small>
          <b>{titleOf(lesson, lang)}{lesson.extra && <ExtraDot />}</b></span>
      </button>
      <p className="jp" lang="ja" dir="ltr" aria-hidden={look === 'faint' || undefined}>
        {segs.map((x, i) => (!x[2] || look === 'faint' ? text(x, i)
          : look === 'known' ? <span key={i} role="button" tabIndex={0} className="lt-g" style={{ '--i': i }} onClick={e => { onPick(); open(e, x[2]) }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); open(e, x[2]) } }}>{text(x, i)}</span>
            : <span key={i} className="lt-gap" role="img" aria-label={s.gap}><span aria-hidden="true">{text(x, i)}</span></span>))}
      </p>
    </section>
  )
}
