// The "New badge!" card. Any API answer with new_badges queues them here (api.js);
// they show one at a time, each until it's tapped away.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import BadgeArt from './BadgeArt'
import CatSprite from '../CatSprite'
import { badgeText, TIER, TIER_POINTS, POINTS } from './badges'
import { BADGE_FAMILY } from './frames'
import { useBack } from '../hooks/useTelegram'

// the 3D coin downloads only when a badge is about to show; if it can't load
// (offline, or an old version after a deploy) the flat medal is used
export const Medal3D = lazy(() => import('./Medal3D').catch(() => ({ default: ({ fallback }) => fallback })))
// the cat scene: if it can't load, the card shows the coin instead
const Celebration = lazy(() => import('./Celebration').catch(() => ({ default: ({ onFail }) => { onFail?.(); return null } })))
export const preload3D = () => {
  import('./Medal3D').catch(() => {})
  import('./Celebration').catch(() => {})
  import('./spriteCat').then(m => m.loadCat()).catch(() => {})     // the cat's pictures
}
function canCelebrate() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}

const shown = new Set()        // the same badge from two parallel requests shows once
let waiting = []               // badges that arrived before the pop-up was on screen
let deliver = null

// Listen from the start: /me can answer before the app has drawn anything.
window.addEventListener('badges', e => {
  const { items = [], delay = 300, again = false } = e.detail || {}
  const fresh = items.filter(b => {
    const key = `${b.id}:${b.level || 1}`
    if (again) { b.again = true; return true }   // "watch the cat again" from the badges screen
    if (shown.has(key)) return false
    shown.add(key)
    return true
  })
  if (!fresh.length) return
  preload3D()
  setTimeout(() => (deliver ? deliver(fresh) : waiting.push(...fresh)), delay)
})

export function showBadges(items, delay = 300, again = false) {
  window.dispatchEvent(new CustomEvent('badges', { detail: { items, delay, again } }))
}

// smaller coin on short screens (phones held sideways)
export const coinSize = () => (window.innerHeight < 380 ? 120 : window.innerHeight < 540 ? 150 : 210)

function FlatMedal({ b, tier }) {
  return (
    <>
      <div className="bp-rays" aria-hidden="true" />
      {b.id === 'levels_open' ? <CatSprite name="door" once size={168} className="bp-cat" />
        : <BadgeArt id={b.id} tier={tier} size={132} level={b.level || 1} className="bp-art" />}
    </>
  )
}

export default function BadgePopup() {
  const [queue, setQueue] = useState([])
  const { t, lang, num } = useT()
  const btn = useRef(null)
  const [stage, setStage] = useState(canCelebrate)       // the 3D cat moment, or the plain card
  const [cardIn, setCardIn] = useState(false)              // the card waits until the cat has the coin

  useEffect(() => {
    deliver = items => setQueue(q => [...q, ...items])
    if (waiting.length) { deliver(waiting); waiting = [] }
    return () => { deliver = null }
  }, [])

  // Mid-quiz or mid-review the badges wait: they show as soon as the round is over
  const [busy, setBusy] = useState(() => document.body.classList.contains('focus'))
  useEffect(() => {
    const watch = new MutationObserver(() => setBusy(document.body.classList.contains('focus')))
    watch.observe(document.body, { attributes: true, attributeFilter: ['class'] })
    return () => watch.disconnect()
  }, [])

  const b = busy ? null : queue[0]
  useEffect(() => {
    if (!b) return
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success')
    if (stage) { setCardIn(false); const safety = setTimeout(() => setCardIn(true), 4500); return () => clearTimeout(safety) }
  }, [b?.id, b?.level])
  useEffect(() => { if (cardIn || !stage) btn.current?.focus() }, [cardIn, stage, b])
  useEffect(() => {
    if (!b) return
    const onKey = e => { if (e.key === 'Escape') next() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [b])

  function next() { setQueue(q => q.slice(1)) }
  useBack(next, !!b)                // Telegram's back closes the card, not the screen under it
  if (!b) return null

  const tier = TIER[b.id] || 'gold'
  let kicker = t('newBadge'), title, jp = '', body, points = null
  if (b.id === 'nap_day')       { kicker = t('napEarnedKicker'); title = t('napEarned'); body = t('napEarnedSub') }
  else if (b.id === 'rescued')  { kicker = t('rescuedKicker');   title = t('rescued');   body = t('rescuedSub') }
  else if (b.id === 'nap_used') { kicker = t('napUsedKicker');   title = t('napUsed');   body = t('napUsedSub') }
  else if (b.id === 'levels_open') { kicker = t('levelsOpenKicker'); title = t('levelsOpen', b.lv || ''); body = b.test ? t('testPassSub') : t('levelsOpenSub') }
  else {
    const tx = badgeText(b.id, lang)
    title = tx.name; jp = tx.jp; body = tx.hint
    points = POINTS[b.id] ?? TIER_POINTS[tier]
    if (BADGE_FAMILY[b.id] === 'secret') { kicker = t('secretFound'); body = `${body} ${t('secretMore')}` }
    if (b.level > 1) kicker = t('levelUp', b.level)
    if (b.again) { kicker = t('yourBadge'); points = 0 }
  }

  const card = (
    <>
        <p className="bp-kicker">{kicker}</p>
        <h2 id="bp-title" className="bp-title">{title}</h2>
        {jp && <p className="bp-jp jp" lang="ja">{jp}</p>}
        <p className="bp-body">{body}</p>
        {points > 0 && <p className="bp-points">{t('plusPaw', num(points))}</p>}
        <button ref={btn} className="btn" onClick={next}>
          {queue.length > 1 ? t('nextBadge', queue.length - 1) : t('nice')}
        </button>
    </>
  )

  if (stage) {
    return (
      <div className="cele" role="dialog" aria-modal="true" aria-labelledby="bp-title">
        <Suspense fallback={null}>
          <Celebration id={b.id} tier={tier} level={b.level || 1} onCard={() => setCardIn(true)} onFail={() => setStage(false)} />
        </Suspense>
        <div className={`bp-card cele-card tier-${tier} ${cardIn ? 'is-in' : ''}`}>
          {card}
          <p className="cele-hint">{t('petHint')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bp-backdrop" onClick={next}>
      <div className={`bp-card tier-${tier}`} role="dialog" aria-modal="true" aria-labelledby="bp-title" onClick={e => e.stopPropagation()}>
        <Suspense fallback={<FlatMedal b={b} tier={tier} />}>
          <Medal3D key={`${b.id}:${b.level || 1}`} id={b.id} tier={tier} level={b.level || 1} size={coinSize()}
            fallback={<FlatMedal b={b} tier={tier} />} />
        </Suspense>
        {card}
      </div>
    </div>
  )
}
