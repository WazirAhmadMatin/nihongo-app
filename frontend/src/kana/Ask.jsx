// The alphabet question for new users (on Home) and the gate in front of the other sections
// while the alphabet comes first. Small on purpose: Home loads it, the course itself loads later.
import { createPortal } from 'react-dom'
import { useT } from '../i18n'
import Icon from '../Icon'
import { AS } from './strings'
import './ask.css'

const useS = () => { const { lang } = useT(); return [AS[lang] || AS.en, lang] }

// ── The first question for a new user (shown on Home) ───────────────────────────
export function AlphabetAsk({ onYes, onNo }) {
  const [s] = useS()
  return createPortal(   // on <body>: the screen's slide-in would put it under the tab bar
    <div className="bp-backdrop guide" role="dialog" aria-modal="true" aria-labelledby="a-ask-title">
      <div className="bp-card guide-card a-ask">
        <div className="a-ask-glyphs jp" lang="ja" aria-hidden="true"><span>あ</span><span>ア</span><span>漢</span></div>
        <h2 id="a-ask-title" className="bp-title">{s.askTitle}</h2>
        <p className="bp-body">{s.askBody}</p>
        <button className="step a-ask-opt is-next" onClick={onYes}>
          <span className="step-dot jp" lang="ja" aria-hidden="true">あ</span>
          <span className="step-text"><b>{s.askYes}</b><span>{s.askYesSub}</span></span>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
        <button className="step a-ask-opt" onClick={onNo}>
          <span className="step-dot" aria-hidden="true"><Icon name="check" size={16} /></span>
          <span className="step-text"><b>{s.askNo}</b><span>{s.askNoSub}</span></span>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
      </div>
    </div>,
    document.body,
  )
}

// In front of reviews, quizzes and kanji while the alphabet comes first
export function AlphabetGate({ status, onGo, onLater }) {
  const [s] = useS()
  const { num } = useT()
  return (
    <div className="screen"><div className="a-gate">
      <div className="a-ask-glyphs jp" lang="ja" aria-hidden="true"><span>あ</span><span>ア</span></div>
      <h2 className="it-title">{s.gateTitle}</h2>
      <p>{s.gateBody(num(status.done), num(status.total))}</p>
      <button className="btn" onClick={onGo}>{s.gateGo}</button>
      <button className="btn-text" onClick={onLater}>{s.gateLater}</button>
    </div></div>
  )
}

// Home's "Today" while the alphabet comes first: the next lesson, one tap away
export function AlphabetCard({ status, onGo }) {
  const [s, lang] = useS()
  const { num } = useT()
  const pct = Math.round(100 * status.done / status.total)
  return (
    <button className="step a-home-card is-next" onClick={onGo}>
      <span className="step-dot jp" lang="ja" aria-hidden="true">{status.hira ? 'ア' : 'あ'}</span>
      <span className="step-text"><b>{s.cardTitle}</b>
        <span>{status.next ? status.next.title[lang] : ''}</span>
        <span className="a-home-bar"><i style={{ width: `${pct}%` }} /></span>
        <span>{s.cardSub(num(status.done), num(status.total))}</span></span>
      <span className="step-go">{s.continue}</span>
    </button>
  )
}
