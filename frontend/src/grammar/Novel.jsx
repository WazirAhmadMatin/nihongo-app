// A level's lessons as a novel (N1): the text runs from top to bottom and from right to left as in a Japanese book, and every
// lesson done writes the next page. After the last one lies a blank manuscript sheet: the lesson to do next.
// Its meaning, its voice and the numbers of all pages are below. Text: data/grammar/cases (look: novel).
import { Fragment, useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { lookUp } from '../lookup'
import Icon from '../Icon'
import Jp from './Jp'
import { haptic, own } from './Teach'
import { GS, patternOf, titleOf } from './strings'
import { useVoice } from './voice'
import { useVoiceGlow } from '../fx/spark'
import { useMist } from '../fx/useMist'
import './letter.css'
import './case.css'
import './novel.css'

const NUMBERS = '一二三四五六七八九十'
const kanjiNo = n => (n <= 10 ? NUMBERS[n - 1] : (n >= 20 ? NUMBERS[Math.floor(n / 10) - 1] : '') + '十' + (n % 10 ? NUMBERS[n % 10 - 1] : ''))
const seen = {}                                             // {level: the lessons done at the last visit}: a new page opens by itself

export default function Novel({ level, go }) {
  const { lang, num, ratio } = useT()
  const s = GS[lang] || GS.en
  const { case: it, lessons } = level
  const done = lessons.filter(L => L.best != null && it.lessons[L.id]).map(L => L.id)
  const here = lessons.find(L => L.best == null)?.id        // the lesson to do next
  const [blank, setBlank] = useState(here)                  // the lesson on the blank sheet
  const [at, setAt] = useState(here || lessons[0].id)       // the page in view
  const [fresh, setFresh] = useState(null)                  // the page just written
  const book = useRef(null)
  const voice = useVoice()
  const wave = useVoiceGlow(voice.now === 0)
  const no = id => lessons.findIndex(x => x.id === id) + 1
  const page = id => book.current.querySelector(`[data-page="${id}"]`)

  function show(id, behavior = 'instant') {
    const b = book.current.getBoundingClientRect(), p = page(id)?.getBoundingClientRect()
    if (p) book.current.scrollBy({ left: Math.round(p.right - b.right), behavior })
    setAt(id)
  }
  useEffect(() => {                                         // runs again when the result of a lesson arrives
    const now = seen[level.level] ? done.find(id => !seen[level.level].includes(id)) : null
    seen[level.level] = done
    setBlank(here); setFresh(now || null)
    show(now || here || lessons[0].id)
  }, [done.length])
  const picked = useRef(false)                              // a sheet asked for by its number: shown once it is there
  useEffect(() => { if (picked.current && blank && !done.includes(blank)) show(blank); picked.current = false }, [blank])

  // On strong phones the page to come shows through the blank sheet as drifting ink, and a new page settles out of it
  const settled = useRef(null)
  useMist(book, `${blank} ${fresh}`, root => {
    const written = fresh !== settled.current && root.querySelector('.nv-page.is-fresh'), sheet = root.querySelector('.nv-blank:has(> p)')
    settled.current = fresh
    return [written && { host: written, settles: true }, sheet && { host: sheet }].filter(Boolean)
  })

  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function scrolled() {                                     // the page that covers the middle of the book
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const b = book.current.getBoundingClientRect(), middle = b.left + b.width / 2
      const now = [...book.current.children].find(p => { const r = p.getBoundingClientRect(); return r.left <= middle && r.right >= middle })
      if (now && now.dataset.page !== at) { voice.stop(); setAt(now.dataset.page) }
    })
  }
  function pick(id) {
    haptic('tap'); voice.stop()
    book.current.scrollIntoView({ block: 'start', behavior: 'smooth' })   // the numbers are below it
    if (done.includes(id)) return show(id, 'smooth')
    if (blank === id) show(id, 'smooth'); else { picked.current = true; setBlank(id) }
  }
  const text = done.includes(at) ? it.lessons[at] : null
  const next = blank && lessons[no(blank) - 1]
  return (
    <div className="lt nv is-novel">
      <header className="lt-top nv-top">
        <h1>{own(it.title, lang)}</h1>
        <span>{s.pageOf(ratio(done.length, lessons.length))}</span>
        <p>{own(it.about, lang)}</p>
      </header>
      <div className="nv-book" ref={book} onScroll={scrolled} lang="ja" dir="ltr" tabIndex={0} aria-label={own(it.title, lang)}>
        {done.map(id => <Page key={id} no={no(id)} id={id} text={it.lessons[id]} points={lessons[no(id) - 1].points} fresh={fresh === id} />)}
        {next && <section className="nv-blank" data-page={blank}>
          <div><small dir={lang === 'fa' ? 'rtl' : 'ltr'} lang={lang}>{s.lesson(num(no(blank)))}</small>
            <b dir={lang === 'fa' ? 'rtl' : 'ltr'} lang={lang}>{titleOf(next, lang)}</b></div>
          {it.lessons[blank] && <p className="nv-ghost" aria-hidden="true">{it.lessons[blank].segs.map(x => x[0]).join('')}</p>}
        </section>}
      </div>
      {text && <section className="nv-means">
        <div className="nv-means-top"><b>{s.lesson(num(no(at)))}</b>
          {voice.can && <button ref={wave} type="button" className={`icon-btn ${voice.now === 0 ? 'is-on' : ''}`} aria-label={s.hear}
            onClick={() => { haptic('tap'); voice.play([{ snd: text.snd, jp: text.segs.map(x => x[0]).join('') }]) }}><Icon name="sound" size={20} /></button>}</div>
        <p dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(text, lang)}</p>
        <button type="button" className="nv-again" onClick={() => go(at)}>{s.againNo(num(no(at)))}</button>
      </section>}
      <section className="cs-who" aria-label={s.who}>
        {it.who.map(w => <div key={w.en}><Jp segs={w.segs} /><small>{own(w, lang)}</small></div>)}
      </section>
      <nav className="nv-pages" aria-label={s.pages}>
        {lessons.map((L, i) => <button key={L.id} type="button" aria-pressed={at === L.id} aria-label={s.lesson(num(i + 1))}
          className={done.includes(L.id) ? 'is-known' : L.id === here ? 'is-next' : ''} onClick={() => pick(L.id)}>{num(i + 1)}</button>)}
      </nav>
      {next && <div className="k-actionbar lt-foot"><button className="btn" onClick={() => go(blank)}>{s.writeNo(num(no(blank)))}</button></div>}
    </div>
  )
}

function Page({ no, id, text, points, fresh }) {
  const { lang } = useT()
  const open = i => { haptic('tap'); lookUp({ kind: 'grammar', id: i, label: patternOf(points.find(p => p.id === i), lang) }) }
  return (
    <section className={`nv-page ${fresh ? 'is-fresh' : ''}`} data-page={id}>
      <h2>{kanjiNo(no)}</h2>
      <p>{text.segs.map(([t, r, i], k) => {
        const word = r ? <ruby>{t}<rt>{r}</rt></ruby> : t
        return i ? <span key={k} role="button" tabIndex={0} className="nv-g" onClick={() => open(i)} onKeyDown={e => { if (e.key === 'Enter') open(i) }}>{word}</span>
          : <Fragment key={k}>{word}</Fragment>
      })}</p>
    </section>
  )
}
