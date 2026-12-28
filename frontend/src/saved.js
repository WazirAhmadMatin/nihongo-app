// The last answer of each screen, kept on this phone, so a screen shows at once and then refreshes
// quietly instead of starting from an empty page. Only what the learner sees anyway, for this person
// and this version of the app; storage that is full or off just means the old way.
import { useCallback, useEffect, useRef, useState } from 'react'

const uid = () => window.Telegram?.WebApp?.initDataUnsafe?.user?.id || 'dev'
const ROOT = 'saved:'
const prefix = () => `${ROOT}${__BUILD__}:${uid()}:`
const today = () => new Date().toDateString()
const KEPT = ['/me', '/learn', '/stats', '/leaderboard', '/badges', '/kanji', '/kana', '/grammar', '/mistakes', '/words?mine=1&limit=30&offset=0']
// Requests that change nothing a screen shows
const HARMLESS = /^\/(events|track|share|tutor|quiz\/explain|mistakes|channel|me\/zone)\b/

const memory = new Map()          // path → { data, day, at }
let learnedAt = null              // when something was last learned: older copies may be out of date
const CHANGED = 'changed'
function lastChange() {
  if (learnedAt == null) { try { learnedAt = Number(localStorage.getItem(prefix() + CHANGED)) || 0 } catch { learnedAt = 0 } }
  return learnedAt
}

// Something was learned since then: an answer from that time may be out of date
export const changedSince = at => at <= lastChange()

// at: when the question was sent (something learned while the answer was on its way isn't in it)
export function keep(path, data, at) {
  if (!KEPT.includes(path)) return
  const copy = { data, day: today(), at }
  memory.set(path, copy)
  // written when the phone has a moment: the big ones take a few milliseconds
  setTimeout(() => { try { localStorage.setItem(prefix() + path, JSON.stringify(copy)) } catch { /* full or off */ } }, 300)
}

// Something was saved on the server
export function studied(path) {
  if (HARMLESS.test(path)) return
  learnedAt = Date.now()
  try { localStorage.setItem(prefix() + CHANGED, learnedAt) } catch { /* storage off */ }
}

// The copy of a screen's answer, or null. current: only one from today with nothing learned since
export function saved(path, current = false) {
  let copy = memory.get(path)
  if (!copy) {
    try { copy = JSON.parse(localStorage.getItem(prefix() + path)) } catch { /* broken or off */ }
    if (!copy) return null
    memory.set(path, copy)
  }
  return current && (copy.day !== today() || copy.at <= lastChange()) ? null : copy.data
}

// Progress was reset, or a screen crashed: start clean
export function forget() {
  memory.clear()
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(ROOT)) localStorage.removeItem(k) } catch { /* storage off */ }
}

// Copies of older versions of the app, or of someone else on this phone
export function tidy() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(ROOT) && !k.startsWith(prefix())) localStorage.removeItem(k) } catch { /* storage off */ }
}

// A screen's data: the kept copy first, then the server's answer. { data, setData, err, load }
// err is set only while there is nothing to show.
export function useSaved(path, ask, { current = false } = {}) {
  const [data, setData] = useState(() => saved(path, current))
  const [err, setErr] = useState(null)
  const live = useRef(true)
  const load = useCallback(() => {
    setErr(null)
    return ask().then(d => { if (live.current) setData(d) }, e => { if (live.current) setErr(e.message) })
  }, [])                                                            // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { live.current = true; load(); return () => { live.current = false } }, [load])
  return { data, setData, err: data ? null : err, load }
}
