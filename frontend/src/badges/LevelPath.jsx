// The level ladder: N5 is open; three of a level's four medals open the next level.
// Shows the medals of the level you're on now, and how close you are to each, and the
// jump-ahead test that opens the level straight away (one try a day).
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useT } from '../i18n'
import { useMe, testPreset } from '../levels'
import { navigate } from '../hooks/useTelegram'
import BadgeArt from './BadgeArt'
import { Art } from '../art'
import { badgeText, TIER } from './badges'

let cache = null                         // the badge progress, shared by every card on screen
// The jump-ahead test for a locked level: a button, or "tried today"
export function LevelTest({ level, L, hot = false }) {
  const { t, num } = useT()
  if (!L?.test) return null
  if (L.test.tried_today?.includes(level)) return <p className="lock-test is-tried">{t('testTried')}</p>
  return (
    <div className="lock-test">
      <button className={hot ? 'btn test-hot' : 'btn-plain'} onClick={() => navigate('quiz', testPreset(level))}>{t('testBtn', level)}</button>
      <span>{t('testSub', num(L.test.questions), num(L.test.pct))}</span>
    </div>
  )
}

const medalsOf = lv => [`${lv}_words`, `${lv}_ace`, `${lv}_allround`, `grad_${lv}`]

// variant="row" (Progress, Matin's chosen board): the four medals side by side, then the test
export default function LevelPath({ compact = false, level = null, variant = 'list' }) {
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
  if (variant === 'row') return (
    <div className="lock-card medal-row-card">
      <p className="lock-sub">{far ? t('pathFar', L.next, target) : t('pathSub', L.need, from, L.next)}
        <b className="path-count" aria-label={t('pathCount', have, L.need)}>{num(have)}/{num(L.need)}</b></p>
      <ul className="medal-row">
        {medalsOf(from.toLowerCase()).map(id => {
          const got = owned.has(id), tx = badgeText(id, lang), p = prog?.[id]
          return (
            <li key={id} className={got ? 'is-got' : ''} title={got ? t('pathGot') : tx.hint}>
              <BadgeArt id={id} tier={TIER[id]} size={54} locked={!got} />
              <b>{tx.name}</b>
              {!got && p && p.goal > 1 && <span className="lock-bar" aria-hidden="true"><span style={{ width: `${Math.min(100, p.value / p.goal * 100)}%` }} /></span>}
            </li>
          )
        })}
      </ul>
      <LevelTest level={target} L={L} hot />
    </div>
  )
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
      <LevelTest level={target} L={L} />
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
    </div>
  )
}
