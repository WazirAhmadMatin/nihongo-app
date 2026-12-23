// Progress bar with the cat riding along it.
import { CatFace } from './quiz/Cat'

export default function Trail({ pct, mood = 'hello' }) {
  const p = Math.max(0, Math.min(100, pct))
  return (
    <div className="trail" aria-hidden="true">
      <div className="progress"><div style={{ width: `${p}%` }} /></div>
      <div className="rider" style={{ insetInlineStart: `${p}%` }}><CatFace mood={mood} size={38} /></div>
    </div>
  )
}
