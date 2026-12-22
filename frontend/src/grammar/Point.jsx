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
import Jp from './Jp'
import { GS, meaning, patternOf, titleOf } from './strings'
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

export default function Point({ p }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const dir = lang === 'fa' ? 'rtl' : 'ltr'
  return (
    <div className="g-point">
      <header className="g-head">
        {p.extra && <span className="g-extra"><i className="g-dot" aria-hidden="true" />{s.extra}</span>}
        <h1 className="jp" lang="ja" dir="ltr">{patternOf(p, lang)}</h1>
        <p dir={dir}>{meaning(p, lang)}</p>
      </header>
      <section className="g-form"><h3>{s.form}</h3><p className="jp" lang="ja" dir="ltr">{lang === 'fa' ? p.form_fa : p.form}</p></section>
      <section className="g-block"><h3>{s.examples}</h3>
        <ul className="g-examples">
          {p.examples.map(x => <li key={x.jp}><Jp segs={x.segs} /><small dir={dir}>{lang === 'fa' ? x.fa : x.en}</small></li>)}
        </ul>
      </section>
      <section className="g-note"><h3>{s.note}</h3><p dir={dir}>{lang === 'fa' ? p.note_fa : p.note_en}</p></section>
      {p.links.length > 0 && <section className="g-block"><h3>{s.compare}</h3>
        <div className="g-rows">{p.links.map(x => <PointRow key={x.id} p={x} />)}</div></section>}
    </div>
  )
}

export function PointSheet({ id, onClose, prev }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  const [p, setP] = useState(null)
  const [err, setErr] = useState(null)
  useEffect(() => { api.grammarPoint(id).then(setP).catch(e => setErr(e.message)) }, [id])
  return createPortal(
    <div className="ws-back" onClick={onClose}>
      <div className="ws-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={p ? patternOf(p, lang) : s.title}>
        <div className="ws-scroll g-sheet">
          <div className="ws-grip" aria-hidden="true" />
          {prev && <button className="chip ws-prev" onClick={onClose} aria-label={s.back}>
            <Icon name="chev" size={14} className="ws-prev-ic" /><span className="jp" lang="ja" dir="ltr">{prev}</span></button>}
          <button className="icon-btn ws-close" onClick={onClose} aria-label={s.close}><Icon name="x" /></button>
          {err && <div className="empty">{err}</div>}
          {!p && !err && <Loading className="loading jp" size={90} text={s.loading} />}
          {p && <>
            <div className="g-sheet-top"><LevelTag level={p.level} /><span className={`g-state is-${p.me.state}`}>{s.state[p.me.state]}</span></div>
            <Point p={p} />
            <p className="g-from">{s.from(titleOf(p.lesson, lang))}</p>
          </>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
