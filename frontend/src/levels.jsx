// Shared level constants and small display helpers.
import { createContext, useContext } from 'react'
import { useT } from './i18n'

// The signed-in user (GET /me), for screens that need the open levels or the rōmaji setting.
export const MeContext = createContext(null)
export const useMe = () => useContext(MeContext) || {}
// Levels the user can study now (only N5 until /me says more are open)
export function useOpenLevels() {
  const { me } = useMe()
  return me?.levels?.unlocked || ['N5']
}
// Rōmaji under N5 words, if the user turned it on
export function useRomaji(level) {
  const { me } = useMe()
  return !!me?.user?.romaji && level === 'N5'
}

export const LEVELS = [null, 'N5', 'N4', 'N3', 'N2', 'N1']
// The jump-ahead test for a locked level, as quiz settings (20 questions, mixed types, no hearts)
export const testPreset = lv => ({ test: lv, mode: 'meaning', level: null, topic: null, missed: false, count: 20, retry: false, timeLimit: 0 })
// "N5" or "N5–N4": the levels a test for lv asks about
export const levelsBelow = lv => { const l = LEVELS.slice(1, LEVELS.indexOf(lv)); return l.length > 1 ? `${l[0]}–${l[l.length - 1]}` : l[0] || '' }
export const levelLabel = (l, t) => l == null ? t('all') : l === 'MY' ? t('mine') : l

export function LevelTag({ level }) {
  const { t } = useT()
  if (!level) return null
  return <span className="lv" style={{ '--lv': `var(--${level})` }}>{level === 'MY' ? t('myWord') : level}</span>
}

// Example sentence with the target word marked.
export function Example({ text, target }) {
  if (!text) return null
  const i = target ? text.indexOf(target) : -1
  if (i < 0) return <>{text}</>
  return <>{text.slice(0, i)}<mark>{target}</mark>{text.slice(i + target.length)}</>
}

// Segmented control
export function Seg({ options, value, onChange, label = o => o, scroll = false }) {
  return (
    <div className={`seg ${scroll ? 'scroll' : ''}`} role="group">
      {options.map(o => (
        <button key={String(o)} aria-pressed={value === o} onClick={() => onChange(o)}>{label(o)}</button>
      ))}
    </div>
  )
}

// One row of a grouped list
export function Row({ title, sub, value, onClick, children, chevron = !!onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag className="row" onClick={onClick}>
      <div className="row-main">
        <div className="row-title">{title}</div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      {value != null && <div className="row-value">{value}</div>}
      {children}
      {chevron && <span className="chev" aria-hidden>{document.documentElement.dir === 'rtl' ? '‹' : '›'}</span>}
    </Tag>
  )
}

// Big card word: shrink long words so they stay on one or two lines
// Font size for the big word on a card. Shrinks on narrow screens so a word
// of up to 8 characters stays on one line, even on a 320px-wide phone.
export function wordSize(text = '', cap = 64) {
  const n = Math.max(1, [...text].length)
  const px = Math.min(cap, n <= 3 ? 64 : n <= 4 ? 56 : n <= 5 ? 48 : n <= 6 ? 42 : n <= 8 ? 34 : 28)
  return n > 8 ? `${px}px` : `max(22px, min(${px}px, calc((100vw - 100px) / ${n})))`
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
