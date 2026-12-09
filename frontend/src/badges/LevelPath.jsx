// The level ladder: N5 is open; three of a level's four medals open the next level.
// Shows the medals of the level you're on now, and how close you are to each.
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useT } from '../i18n'
import { useMe, LevelTag } from '../levels'
import BadgeArt from './BadgeArt'
import { Art } from '../art'
import { badgeText, TIER } from './badges'

let cache = null                         // the badge progress, shared by every card on screen
const medalsOf = lv => [`${lv}_words`, `${lv}_ace`, `${lv}_allround`, `grad_${lv}`]

export default function LevelPath({ compact = false, level = null }) {
  const { me } = useMe()
  const { t, lang, num } = useT()
  const [prog, setProg] = useState(cache)
  useEffect(() => {
    let live = true
    api.badges().then(d => { cache = d.progress; if (live) setProg(d.progress) }).catch(() => {})
    return () => { live = false }
  }, [])
  const L = me?.levels
  if (!L?.next) return null                                  // every level is open
  const target = level && !L.unlocked.includes(level) ? level : L.next
  const from = L.current || 'N5'
  const owned = new Set(L.path?.[from] || [])
  const have = medalsOf(from.toLowerCase()).filter(id => owned.has(id)).length
  const far = target !== L.next                              // a level further up: open the next one first
  return (
    <div className={`lock-card ${compact ? 'is-compact' : ''}`}>
      <div className="lock-head">
        <Art id="locked" size={compact ? 48 : 64} className="lock-art" />
        <div>
          <div className="lock-title">{t('pathTitle', target)}</div>
          <div className="lock-sub">{far ? t('pathFar', L.next, target) : t('pathSub', L.need, from, L.next)}</div>
        </div>
        <span className="path-count" aria-label={t('pathCount', have, L.need)}>{num(have)}/{num(L.need)}</span>
      </div>
      {!compact && (
        <ul className="path-medals">
          {medalsOf(from.toLowerCase()).map(id => {
            const got = owned.has(id), tx = badgeText(id, lang), p = prog?.[id]
            return (
              <li key={id} className={got ? 'is-got' : ''}>
                <BadgeArt id={id} tier={TIER[id]} size={46} locked={!got} />
                <div className="path-main">
                  <b>{tx.name}</b>
                  <span>{got ? t('pathGot') : tx.hint}</span>
                  {!got && p && p.goal > 1 && (
                    <div className="lock-bar" role="progressbar" aria-valuemin={0} aria-valuemax={p.goal} aria-valuenow={p.value}>
                      <span style={{ width: `${Math.min(100, p.value / p.goal * 100)}%` }} />
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {compact && <p className="lock-how"><LevelTag level={from} /> {t('pathCompact', from)}</p>}
    </div>
  )
}
