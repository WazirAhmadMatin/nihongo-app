// One grammar point: what it means, how to build it, examples and what to compare it with. Used in a
// lesson and on the grammar page (PointSheet), which opens over any screen: lookUp({ kind: 'grammar', id }).
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { useT } from '../i18n'
import { lookUp } from '../lookup'
import { LevelTag } from '../levels'
import Icon from '../Icon'
import Loading from '../Loading'
import LoadError from '../LoadError'
import Cards from './Cards'
import { GS, meaning, patternOf, titleOf } from './strings'
import { useVoice } from './voice'
import '../word.css'
import './grammar.css'

export const openPoint = (p, lang) => lookUp({ kind: 'grammar', id: p.id, label: patternOf(p, lang) })

// The dot on grammar beyond the core course
export function ExtraDot() {
  const { lang } = useT()
  return <i className="g-dot" role="img" aria-label={(GS[lang] || GS.en).extra} />
}

// A short row that opens a point's page
export function PointRow({ p }) {
  const { lang } = useT()
  return (
    <button type="button" className={`g-row ${p.state ? `is-${p.state}` : ''}`} onClick={() => openPoint(p, lang)}>
      <b className="jp" lang="ja" dir="ltr">{patternOf(p, lang)}{p.extra && <ExtraDot />}</b>
      <small dir={lang === 'fa' ? 'rtl' : 'ltr'}>{meaning(p, lang)}</small>
      {p.state === 'known' ? <Icon name="check" size={16} className="g-row-end is-ok" /> : <Icon name="chev" size={16} className="g-row-end" />}
    </button>
  )
}

// The name of a point. One with several forms gets a line break only between them, never inside one.
const parts = (text, at) => text.split(at).map((x, i) => <span key={i}>{x}</span>)
export function Pattern({ p }) {
  const { lang } = useT()
  return <h1 className="jp g-pattern" lang="ja" dir="ltr">{parts(patternOf(p, lang), / \/ /)}</h1>
}

// examples: false in a lesson that shows them one by one after this
export default function Point({ p, examples = true }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const dir = lang === 'fa' ? 'rtl' : 'ltr'
  const voice = useVoice()
  return (
    <div className="g-point">
      <header className="g-head">
        {p.extra && <span className="g-extra"><i className="g-dot" aria-hidden="true" />{s.extra}</span>}
        <Pattern p={p} />
        <p dir={dir}>{meaning(p, lang)}</p>
      </header>
      <p className="g-note" dir={dir}>{lang === 'fa' ? p.note_fa : p.note_en}</p>
      <section className="g-form"><h3>{s.form}</h3>
        <p className="jp" lang="ja" dir="ltr">{parts(lang === 'fa' ? p.form_fa : p.form, / · |・(?=V|N|〜|\u2068)/)}</p></section>
      {examples && <section><h3>{s.examples}</h3><Cards items={p.examples} voice={voice} /></section>}
      {p.links.length > 0 && <section><h3>{s.compare}</h3>
        <div className="g-rows">{p.links.map(x => <PointRow key={x.id} p={x} />)}</div></section>}
    </div>
  )
}

export function PointSheet({ id, onClose, prev }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [p, setP] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => { setErr(null); api.grammarPoint(id).then(setP).catch(e => setErr(e.message)) }
  useEffect(load, [id])  // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="ws-back" onClick={onClose}>
      <div className="ws-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={p ? patternOf(p, lang) : s.title}>
        <div className="ws-scroll g-sheet">
          <div className="g-bar">
            <div className="ws-grip" aria-hidden="true" />
            {prev && <button className="chip g-prev" onClick={onClose} aria-label={s.back}>
              <Icon name="chev" size={14} className="ws-prev-ic" /><span className="jp" lang="ja" dir="ltr">{prev}</span></button>}
            {p && <><LevelTag level={p.level} /><span className={`g-state is-${p.me.state}`}>{s.state[p.me.state]}</span></>}
            <button className="icon-btn ws-close" onClick={onClose} aria-label={s.close}><Icon name="x" /></button>
          </div>
          {err && <LoadError message={err} onRetry={load} />}
          {!p && !err && <Loading className="loading jp" size={90} text={s.loading} />}
          {p && <>
            <Point p={p} />
            <p className="g-from">{s.from(titleOf(p.lesson, lang))}<br />{s.realFrom}</p>
          </>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
