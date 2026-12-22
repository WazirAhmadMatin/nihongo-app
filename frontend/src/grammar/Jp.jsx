// A Japanese sentence with furigana, from the segments the server sends: [text, furigana, 1 = the grammar].
// blank: the grammar is left out (a question or a review card before the answer).
const Ruby = ({ parts }) => parts.map(([t, r], i) => (r ? <ruby key={i}>{t}<rt>{r}</rt></ruby> : <span key={i}>{t}</span>))

// Neighbours that are all grammar, or all not: 朝{から}晩{まで} is four runs
function runs(segs) {
  const out = []
  for (const x of segs) {
    const last = out[out.length - 1]
    if (last && Boolean(last.mark) === Boolean(x[2])) last.parts.push(x)
    else out.push({ mark: x[2], parts: [x] })
  }
  return out
}

export default function Jp({ segs, blank = false, className = '' }) {
  return (
    <span className={`jp g-jp ${className}`} lang="ja" dir="ltr">
      {runs(segs).map(({ mark, parts }, i) => (!mark ? <Ruby key={i} parts={parts} />
        : blank ? <span key={i} className="g-blank" role="img" aria-label="＿＿" />
          : <mark key={i}><Ruby parts={parts} /></mark>))}
    </span>
  )
}
