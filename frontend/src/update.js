// After a new deploy, an app that was opened earlier still points at the old section
// files, which no longer exist on the server. A failed section load means "a new
// version is out": reload to pick it up. At most once in 30 seconds, so a reload
// that still fails shows the error screen instead of looping.
import { savesDone } from './api'

const KEY = 'reloadedForUpdateAt'
const GAP = 30_000

export function isStaleChunk(err) {
  const msg = String(err?.message || err || '')
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to load module script|Unable to preload CSS/i.test(msg)
}

export function reloadForUpdate() {
  let last = 0
  try { last = Number(sessionStorage.getItem(KEY)) || 0 } catch { /* storage off */ }
  if (Date.now() - last < GAP) return false
  try { sessionStorage.setItem(KEY, String(Date.now())) } catch { /* storage off */ }
  // Only the page reloads: progress lives on the server and local settings stay.
  // Answers still on their way are sent first.
  savesDone().then(() => location.reload())
  return true
}

// A section load that fails reloads the app (the loader stays up meanwhile)
export function reloadOnce(err) {
  if (!isStaleChunk(err) || !reloadForUpdate()) throw err
  return new Promise(() => {})
}
