// A level's lessons as a case to solve: who is suspected, and a board where every lesson pins up its clue. A red string joins
// the clues found and leads to the next one. A tap on a clue opens it: the whole note, with its grammar to tap.
// Text: data/grammar/cases. A lesson without a clue yet is on the board with its name only.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { lookUp } from '../lookup'
import Icon from '../Icon'
import Jp from './Jp'
import { haptic, own } from './Teach'
import { GS, patternOf, titleOf } from './strings'
import { useVoice } from './voice'
import { useVoiceGlow } from '../fx/spark'
import { canFireworks } from '../fx/capable'
import { useMist } from '../fx/useMist'
import './letter.css'
import './case.css'

const STOPS = /^[、。」』！？…]+/                             // never first on a line: they stay with the grammar before them
const seen = {}                                             // {level: the lessons done at the last visit}: a new clue opens by itself

export default function Case({ level, go }) {
  const { lang, num } = useT()
  const s = GS[lang] || GS.en
  const { case: it, lessons } = level
  const done = lessons.filter(L => L.best != null).map(L => L.id)
  const here = lessons.find(L => L.best == null)?.id        // the lesson to do next
  const [at, setAt] = useState(here || lessons[0].id)       // the card the button at the foot is about
  const [open, setOpen] = useState(null)                    // the clue being read
  const [fresh, setFresh] = useState(null)                  // the clue just found: its text settles out of ink
  const board = useRef(null)
  const voice = useVoice()
  useEffect(() => {                                         // runs again when the result of a lesson arrives
    const now = seen[level.level] ? done.find(id => !seen[level.level].includes(id)) : null
    seen[level.level] = done
    if (now) { setAt(here || now); if (it.lessons[now]) { setOpen(now); setFresh(now) } }
  }, [done.length])
  useEffect(() => { if (open) board.current.querySelector(`[data-clue="${open}"]`)?.scrollIntoView() }, [open])
  useMist(board, fresh, root => [...root.querySelectorAll(`[data-clue="${fresh}"].is-open`)].map(host => ({ host, settles: true })))
  useEffect(() => {                                         // a lamp over the board, on strong phones
    if (!canFireworks()) return
    let gone = false, off
    import('../fx/board').then(m => { if (!gone && board.current) off = m.lightBoard(board.current) }).catch(() => {})
    return () => { gone = true; off?.() }
  }, [done.length])
  function tap(id) {
    haptic('tap'); voice.stop(); setAt(id)
    setOpen(open !== id && done.includes(id) && it.lessons[id] ? id : null)
  }
  const no = id => num(lessons.findIndex(x => x.id === id) + 1)
  return (
    <div className="lt cs">
      <header className="lt-top">
        <h1>{own(it.title, lang)}</h1>
        <p>{own(it.about, lang)}</p>
        <div className="lt-count"><i aria-hidden="true"><i style={{ width: `${100 * done.length / lessons.length}%` }} /></i>
          <span>{s.clues(num(done.length), num(lessons.length))}</span></div>
      </header>
      <section className="cs-who" aria-label={s.who}>
        {it.who.map(w => <div key={w.en}><Jp segs={w.segs} /><small>{own(w, lang)}</small></div>)}
      </section>
      <div className="cs-board" ref={board}>
        <Thread upTo={[...done, here].join()} open={open} />
        {lessons.map(L => {
          const known = done.includes(L.id), clue = known && it.lessons[L.id]
          return <Clue key={L.id} L={L} no={no(L.id)} clue={clue} open={open === L.id} on={at === L.id} voice={voice}
            look={known ? 'known' : L.id === here ? 'next' : 'later'} onTap={() => tap(L.id)} />
        })}
      </div>
      <div className="k-actionbar lt-foot">
        <button className={done.includes(at) ? 'btn-plain' : 'btn'} onClick={() => go(at)}>{(done.includes(at) ? s.againNo : s.startNo)(no(at))}</button>
      </div>
    </div>
  )
}

function Clue({ L, no, clue, look, open, on, voice, onTap }) {
  const { lang } = useT()
  const wave = useVoiceGlow(open && voice.now === 0)
  const s = GS[lang] || GS.en
  const page = id => { haptic('tap'); lookUp({ kind: 'grammar', id, label: patternOf(L.points.find(p => p.id === id), lang) }) }
  return (
    <article className={`cs-clue is-${look} ${open ? 'is-open' : ''} ${on ? 'is-on' : ''}`} data-clue={L.id}>
      <i className="cs-pin" data-string={look !== 'later' ? '' : undefined} aria-hidden="true" />
      <button type="button" className="cs-head" aria-expanded={clue ? open : undefined} aria-pressed={on} onClick={onTap}>
        <small>{s.clue(no)}{look === 'next' ? ` · ${s.upNext}` : ''}{look === 'known' && !clue ? ` · ${s.isDone}` : ''}</small>
        {clue && !open ? <span dir="ltr"><Jp segs={clue.note} /></span> : <b>{titleOf(L, lang)}</b>}
      </button>
      {open && <>
        <p className="jp cs-text" lang="ja" dir="ltr">{clue.segs.map(([t, r, id], i) => {
          const text = r ? <ruby>{t}<rt>{r}</rt></ruby> : clue.segs[i - 1]?.[2] && !id ? t.replace(STOPS, '') : t
          return id ? <span key={i} className="cs-g"><button type="button" className="lt-g" onClick={() => page(id)}>{text}</button>{clue.segs[i + 1]?.[0].match(STOPS)}</span>
            : <span key={i}>{text}</span>
        })}</p>
        <div className="cs-mine">
          <p dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(clue, lang)}</p>
          {voice.can && <button ref={wave} type="button" className={`icon-btn ${voice.now === 0 ? 'is-on' : ''}`} aria-label={s.hear}
            onClick={() => { haptic('tap'); voice.play([{ snd: clue.snd, jp: clue.segs.map(x => x[0]).join('') }]) }}><Icon name="sound" size={20} /></button>}
        </div>
      </>}
    </article>
  )
}

// The red string from pin to pin, drawn again whenever the cards move
function Thread({ upTo, open }) {
  const svg = useRef(null)
  const [d, setD] = useState('')
  useLayoutEffect(() => {
    const board = svg.current.parentElement
    const draw = () => {
      const o = board.getBoundingClientRect()
      setD([...board.querySelectorAll('[data-string]')].map((el, i) => {
        const b = el.getBoundingClientRect()
        return `${i ? 'L' : 'M'}${Math.round(b.left + b.width / 2 - o.left)} ${Math.round(b.top + b.height / 2 - o.top)}`
      }).join(''))
    }
    draw()
    const eye = new ResizeObserver(draw)
    eye.observe(board)
    return () => eye.disconnect()
  }, [upTo, open])
  return <svg ref={svg} className="cs-string" aria-hidden="true"><path d={d} /></svg>
}
