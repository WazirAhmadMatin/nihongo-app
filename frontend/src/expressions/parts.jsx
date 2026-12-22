// Pieces shared by the Expressions section and the review card of an expression
import { useT } from '../i18n'
import { XS } from './strings'
import './expressions.css'

// [[text, reading], …] with furigana over the kanji
export function Jp({ segs }) {
  return <span className="jp x-jp" lang="ja" dir="ltr">{segs.map(([s, r], i) => (r ? <ruby key={i}>{s}<rt>{r}</rt></ruby> : <span key={i}>{s}</span>))}</span>
}

// Long expressions get smaller letters, so they stay on one or two lines
export const phraseSize = p => (p.length <= 6 ? 40 : p.length <= 8 ? 32 : p.length <= 11 ? 26 : 22)

// The short dialogue: the narrator on one side, the others on the other. gap: { line, before, after } hides the expression.
export function Dialogue({ x, gap = null, filled = null, translate = true }) {
  const { lang } = useT()
  return (
    <div className="x-dialogue">
      {x.dialogue.map((ln, i) => (
        <div key={i} className={`x-line ${ln.who === 'main' ? 'is-me' : ''}`}>
          <p dir="ltr">{gap?.line === i
            ? <>{gap.before.length > 0 && <Jp segs={gap.before} />}<span className={`x-gap jp ${filled ? 'is-filled' : ''}`} lang="ja">{filled || '？'}</span><Jp segs={gap.after} /></>
            : <Jp segs={ln.ruby} />}</p>
          {translate && <small dir="auto">{ln[lang] || ln.en}</small>}
        </div>
      ))}
    </div>
  )
}

export function Warning({ x }) {
  const { lang } = useT()
  const text = (x[lang] || x.en).warning
  return text ? <p className="x-warning" dir="auto">⚠️ {text}</p> : null
}

// A note with Japanese words inside it: each Japanese part keeps its own font and direction
const JP_PART = /([〜]?[ぁ-ゖァ-ヺー一-鿿々]+[〜！？]*)/
const Mixed = ({ text }) => text.split(JP_PART).map((part, i) => (i % 2 ? <bdi key={i} className="jp" lang="ja">{part}</bdi> : part))

// How people around Osaka say the same thing: extra, clearly marked as dialect, never asked in a question
export function Kansai({ x }) {
  const { lang } = useT()
  if (!x.kansai) return null
  return (
    <div className="x-kansai">
      <small>{(XS[lang] || XS.en).kansai}</small>
      <b><Jp segs={x.kansai.ruby} /></b>
      <p><Mixed text={x.kansai[lang] || x.kansai.en} /></p>
    </div>
  )
}
