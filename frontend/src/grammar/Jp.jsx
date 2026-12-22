// A Japanese sentence with furigana, from the segments the server sends: [text, furigana, 1 = the grammar].
// blank: the grammar is left out (a question or a review card before the answer).
const Ruby = ({ parts }) => parts.map(([t, r], i) => (r ? <ruby key={i}>{t}<rt>{r}</rt></ruby> : <span key={i}>{t}</span>))

export default function Jp({ segs, blank = false, className = '' }) {
  const at = segs.findIndex(x => x[2])
  const mark = segs.filter(x => x[2])
  const show = <Ruby parts={segs.slice(0, at)} />
  return (
    <span className={`jp g-jp ${className}`} lang="ja" dir="ltr">
      {at < 0 ? <Ruby parts={segs} /> : <>
        {show}
        {blank ? <span className="g-blank" role="img" aria-label="＿＿" /> : <mark><Ruby parts={mark} /></mark>}
        <Ruby parts={segs.slice(at + mark.length)} />
      </>}
    </span>
  )
}
