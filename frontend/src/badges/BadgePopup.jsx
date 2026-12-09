// The "New badge!" card. Any API answer with new_badges queues them here (api.js);
// they show one at a time, each until it's tapped away.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import BadgeArt from './BadgeArt'
import { badgeText, TIER, TIER_POINTS, POINTS } from './badges'
import { BADGE_FAMILY } from './frames'

// the 3D coin downloads only when a badge is about to show; if it can't load
// (offline, or an old version after a deploy) the flat medal is used
export const Medal3D = lazy(() => import('./Medal3D').catch(() => ({ default: ({ fallback }) => fallback })))
export const preload3D = () => import('./Medal3D').catch(() => {})

const shown = new Set()        // the same badge from two parallel requests shows once
let waiting = []               // badges that arrived before the pop-up was on screen
let deliver = null

// Listen from the start: /me can answer before the app has drawn anything.
window.addEventListener('badges', e => {
  const { items = [], delay = 300 } = e.detail || {}
  const fresh = items.filter(b => {
    const key = `${b.id}:${b.level || 1}`
    if (shown.has(key)) return false
    shown.add(key)
    return true
  })
  if (!fresh.length) return
  preload3D()
  setTimeout(() => (deliver ? deliver(fresh) : waiting.push(...fresh)), delay)
})

export function showBadges(items, delay = 300) {
  window.dispatchEvent(new CustomEvent('badges', { detail: { items, delay } }))
}

// smaller coin on short screens (phones held sideways)
export const coinSize = () => (window.innerHeight < 380 ? 120 : window.innerHeight < 540 ? 150 : 210)

function FlatMedal({ b, tier }) {
  return (
    <>
      <div className="bp-rays" aria-hidden="true" />
      <BadgeArt id={b.id} tier={tier} size={132} level={b.level || 1} className="bp-art" />
    </>
  )
}

export default function BadgePopup() {
  const [queue, setQueue] = useState([])
  const { t, lang, num } = useT()
  const btn = useRef(null)

  useEffect(() => {
    deliver = items => setQueue(q => [...q, ...items])
    if (waiting.length) { deliver(waiting); waiting = [] }
    return () => { deliver = null }
  }, [])

  const b = queue[0]
  useEffect(() => {
    if (!b) return
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success')
    btn.current?.focus()
    const onKey = e => { if (e.key === 'Escape') next() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [b])

  function next() { setQueue(q => q.slice(1)) }
  if (!b) return null

  const tier = TIER[b.id] || 'gold'
  let kicker = t('newBadge'), title, jp = '', body, points = null
  if (b.id === 'nap_day')       { kicker = t('napEarnedKicker'); title = t('napEarned'); body = t('napEarnedSub') }
  else if (b.id === 'rescued')  { kicker = t('rescuedKicker');   title = t('rescued');   body = t('rescuedSub') }
  else if (b.id === 'nap_used') { kicker = t('napUsedKicker');   title = t('napUsed');   body = t('napUsedSub') }
  else {
    const tx = badgeText(b.id, lang)
    title = tx.name; jp = tx.jp; body = tx.hint
    points = POINTS[b.id] ?? TIER_POINTS[tier]
    if (BADGE_FAMILY[b.id] === 'secret') { kicker = t('secretFound'); body = `${body} ${t('secretMore')}` }
    if (b.level > 1) kicker = t('levelUp', b.level)
  }

  return (
    <div className="bp-backdrop" onClick={next}>
      <div className={`bp-card tier-${tier}`} role="dialog" aria-modal="true" aria-labelledby="bp-title" onClick={e => e.stopPropagation()}>
        <Suspense fallback={<FlatMedal b={b} tier={tier} />}>
          <Medal3D key={`${b.id}:${b.level || 1}`} id={b.id} tier={tier} level={b.level || 1} size={coinSize()}
            fallback={<FlatMedal b={b} tier={tier} />} />
        </Suspense>
        <p className="bp-kicker">{kicker}</p>
        <h2 id="bp-title" className="bp-title">{title}</h2>
        {jp && <p className="bp-jp jp" lang="ja">{jp}</p>}
        <p className="bp-body">{body}</p>
        {points > 0 && <p className="bp-points">{t('plusPaw', num(points))}</p>}
        <button ref={btn} className="btn" onClick={next}>
          {queue.length > 1 ? t('nextBadge', queue.length - 1) : t('nice')}
        </button>
      </div>
    </div>
  )
}
