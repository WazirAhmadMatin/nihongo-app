// Example sentences as cards, easy ones first (never labelled so: the owner's wish). Used in a lesson and on a
// grammar page. Content: data/grammar/examples.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, m as motion } from 'motion/react'
import { useT } from '../i18n'
import Icon from '../Icon'
import Jp from './Jp'
import Source from './Source'
import { haptic, own } from './Teach'
import { GS } from './strings'
import './page.css'

// One sentence at a time, on a card to swipe. While the voice reads, the cards follow it to the end; the arrows and
// the finger work without it too. A tap on the card reads it once more.
const CARD = {
  from: side => ({ x: side * 260, rotate: side * 5, opacity: 0 }),
  here: { x: 0, rotate: 0, opacity: 1 },
  gone: side => ({ x: side * -260, rotate: side * -5, opacity: 0 }),
}
const Sentence = ({ x, lang }) => <>
  <div className="pg-line">
    {x.other && <small className="pg-other">{(GS[lang] || GS.en).otherForm} <Jp segs={x.segs.filter(s => s[2]).map(([a, b]) => [a, b, 0])} /></small>}
    <Jp segs={x.segs} />
    <p className="pg-said" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(x, lang)}</p>
  </div>
  <Source x={x.source} />
</>
export default function Cards({ items, voice, onLast }) {
  const { lang, ratio } = useT()
  const s = GS[lang] || GS.en
  const [[k, step], setAt] = useState([0, 1])               // the card, and which way it came: 1 forward, -1 back
  const { now, can, play, stop } = voice
  const dragged = useRef(false)
  const go = to => setAt(([was]) => (to === was ? [was, 1] : [to, to > was ? 1 : -1]))
  useEffect(() => { if (now != null) go(now) }, [now])
  const read = (from, to = items.length - 1) => play(items, from, to, lang === 'fa' ? 'fa' : 'en')
  function move(to) {
    if (to < 0 || to >= items.length) return
    haptic('tap'); go(to)
    if (now != null) read(to)
  }
  const last = k === items.length - 1
  useEffect(() => { if (last) onLast?.() }, [last])
  const e = items[k]
  const ahead = lang === 'fa' ? -1 : 1                      // the next card waits on the right; in Persian on the left
  const side = step * ahead
  function dropped(_, d) {
    const pull = d.offset.x + d.velocity.x * .15
    if (Math.abs(pull) > 80) move(k + (pull < 0 ? ahead : -ahead))
  }
  return (
    <div className={`pg-cards ${now != null ? 'is-now' : ''}`}>
      <div className="pg-steps" role="img" aria-label={ratio(k + 1, items.length)}>{items.map((_, i) => <i key={i} className={i <= k ? 'is-on' : ''} />)}</div>
      <div className="pg-stack">
        {/* every sentence, unseen and in one place: the card is as tall as the longest, so the buttons never move */}
        {items.map((x, i) => <div key={i} className="pg-one pg-room" aria-hidden="true"><Sentence x={x} lang={lang} /></div>)}
        <AnimatePresence initial={false} custom={side} mode="popLayout">
          <motion.section key={k} className="pg-one" aria-live="polite" custom={side} variants={CARD}
            initial="from" animate="here" exit="gone" transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            drag="x" dragSnapToOrigin dragElastic={.8} dragConstraints={{ left: 0, right: 0 }}
            onPointerDown={() => { dragged.current = false }} onDragStart={() => { dragged.current = true }} onDragEnd={dropped}
            onClick={ev => { if (can && !dragged.current && !ev.target.closest('a')) { haptic('tap'); read(k, now != null ? items.length - 1 : k) } }}>
            <Sentence x={e} lang={lang} />
          </motion.section>
        </AnimatePresence>
      </div>
      <div className="pg-player">
        <button type="button" className="icon-btn" onClick={() => move(k - 1)} disabled={k === 0} aria-label={s.prevSentence}><Icon name="chev" size={20} className="k-prev-ic" /></button>
        {can && <motion.button type="button" className="pg-play" whileTap={{ scale: .9 }} onClick={() => { haptic('tap'); if (now != null) stop(); else read(last ? 0 : k) }}
          aria-label={now != null ? s.pause : s.hearAll}><Icon name={now != null ? 'pause' : 'play'} size={22} /></motion.button>}
        <button type="button" className="icon-btn" onClick={() => move(k + 1)} disabled={last} aria-label={s.nextSentence}><Icon name="chev" size={20} className="pg-next-ic" /></button>
      </div>
    </div>
  )
}
