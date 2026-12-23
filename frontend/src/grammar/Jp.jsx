// A Japanese sentence with furigana, from the segments the server sends: [text, furigana, 1 = the grammar].
// A line ends only between phrases (phrases.js), never inside a word: たく/さん.
// blank: the grammar is left out (a question or a review card before the answer).
import { Fragment } from 'react'
import { phraseStarts } from './phrases'

const Ruby = ({ parts, breaks }) => parts.map(({ t, r, at }, i) => {
  if (r) return <Fragment key={i}>{breaks.has(at) && <wbr />}<ruby>{t}<rt>{r}</rt></ruby></Fragment>
  const out = []
  let from = 0
  for (let k = 0; k < t.length; k++) if (breaks.has(at + k)) { out.push(t.slice(from, k), <wbr key={k} />); from = k }
  return <span key={i}>{out}{t.slice(from)}</span>
})

const STOPS = /^[、。」』！？…]+/                             // never first on a line: they stay with the grammar before them

// Neighbours that are all grammar, or all not: 朝{から}晩{まで} is four runs
function runs(segs) {
  const out = []
  let at = 0
  for (const [t, r, mark] of segs) {
    const last = out[out.length - 1], part = { t, r, at }
    at += t.length
    if (last && Boolean(last.mark) === Boolean(mark)) last.parts.push(part)
    else out.push({ mark, parts: [part] })
  }
  return out
}

export default function Jp({ segs, blank = false, className = '' }) {
  const breaks = phraseStarts(segs.map(s => s[0]).join(''))
  const all = runs(segs)
  const stops = i => (all[i]?.parts[0].r ? '' : all[i]?.parts[0].t.match(STOPS)?.[0] || '')
  return (
    <span className={`jp g-jp ${className}`} lang="ja" dir="ltr">
      {all.map(({ mark, parts }, i) => {
        if (!mark) {
          const [first, ...rest] = parts, cut = i ? stops(i).length : 0
          return <Ruby key={i} parts={cut ? [{ ...first, t: first.t.slice(cut), at: first.at + cut }, ...rest] : parts} breaks={breaks} />
        }
        return <Fragment key={i}>{breaks.has(parts[0].at) && <wbr />}<span className="g-kept">
          {blank ? <span className="g-blank" role="img" aria-label="＿＿" /> : <mark><Ruby parts={parts} breaks={breaks} /></mark>}{stops(i + 1)}
        </span></Fragment>
      })}
    </span>
  )
}
