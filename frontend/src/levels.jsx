// Shared level constants and small display helpers.
import { createContext, useContext } from 'react'
import { useT } from './i18n'

// The signed-in user (GET /me), for screens that need the open levels or the rōmaji setting.
export const MeContext = createContext(null)
export const useMe = () => useContext(MeContext) || {}
// Levels the user can study now (N5 and N4 until N3–N1 are opened)
export function useOpenLevels() {
  const { me } = useMe()
  return me?.levels?.unlocked || ['N5', 'N4']
}
// Rōmaji under N5 words, if the user turned it on
export function useRomaji(level) {
  const { me } = useMe()
  return !!me?.user?.romaji && level === 'N5'
}

export const LEVELS = [null, 'N5', 'N4', 'N3', 'N2', 'N1']
export const levelLabel = (l, t) => l == null ? t('all') : l === 'MY' ? t('mine') : l

export function LevelTag({ level }) {
  const { t } = useT()
  if (!level) return null
  return <span className="lv" style={{ '--lv': `var(--${level})` }}>{level === 'MY' ? t('myWord') : level}</span>
}

// How far the user is from opening N3–N1: one bar for N5 (60%) and one for N4 (70%).
export function LockCard({ compact = false }) {
  const { me } = useMe()
  const { t, num } = useT()
  const goals = me?.levels?.goals
  if (!goals) return null
  return (
    <div className={`lock-card ${compact ? 'is-compact' : ''}`}>
      <div className="lock-head">
        <span className="lock-icon" aria-hidden="true">🔒</span>
        <div>
          <div className="lock-title">{t('lockTitle')}</div>
          <div className="lock-sub">{t('lockSub')}</div>
        </div>
      </div>
      {['N5', 'N4'].map(lv => {
        const g = goals[lv]
        const done = g.known >= g.need
        return (
          <div key={lv} className={`lock-goal ${done ? 'is-done' : ''}`}>
            <div className="lock-goal-top">
              <LevelTag level={lv} />
              <span>{done ? t('lockDone') : t('lockNeed', num(g.known), num(g.need), num(g.goal))}</span>
            </div>
            <div className="lock-bar" role="progressbar" aria-valuemin={0} aria-valuemax={g.need} aria-valuenow={Math.min(g.known, g.need)}>
              <span style={{ width: `${Math.min(100, g.known / g.need * 100)}%` }} />
            </div>
          </div>
        )
      })}
      {!compact && <p className="lock-how">{t('lockHow')}</p>}
    </div>
  )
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
