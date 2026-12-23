// Small pieces of the grammar lessons, and the sentences of a point one by one with the meaning covered (Deck), for
// the lessons without practice.
import { useState } from 'react'
import { useT } from '../i18n'
import Icon from '../Icon'
import Jp from './Jp'
import Source from './Source'
import { GS } from './strings'
import './play.css'

export const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)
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
    <div key={k} className="p-card p-sentence">
      <div className="p-deck-top">
        <button type="button" className="icon-btn small" onClick={() => go(k - 1)} disabled={k === 0} aria-label={s.prevSentence}>
          <Icon name="chev" size={16} className="k-prev-ic" /></button>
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
