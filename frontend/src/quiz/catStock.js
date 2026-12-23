// Cat GIFs from the server's GIPHY stock, fetched and preloaded while the quiz runs,
// so the results screen can show one at once.
import { api } from '../api'

const ready = { win: null, lose: null }   // a preloaded cat per category, or null
let pending = null                          // the request in flight, if any

const key = kind => `lastGiphy:${kind}`
export function lastId(kind) {
  try { return localStorage.getItem(key(kind)) } catch { return null }
}
function remember(kind, id) {
  try { localStorage.setItem(key(kind), id) } catch { /* storage off: fine */ }
}

const load = url => new Promise(resolve => {
  const img = new Image()
  img.onload = () => resolve(true)
  img.onerror = () => resolve(false)
  img.src = url
})

// WebP first (smaller, faster); if the phone refuses it, the GIF version.
async function preload(item) {
  if (await load(item.webp)) return true
  if (item.gif && item.gif !== item.webp && await load(item.gif)) { item.webp = item.gif; return true }
  return false
}

// Call when a quiz starts. Cheap: one small request, two images.
export function prefetchCats() {
  if (pending || (ready.win && ready.lose)) return pending
  const avoid = ['win', 'lose'].map(lastId).filter(Boolean)
  pending = api.cats(avoid)
    .then(async res => {
      await Promise.all(['win', 'lose'].map(async kind => {
        if (ready[kind]) return
        for (const item of res[kind] || []) {
          if (item.id === lastId(kind)) continue
          if (await preload(item)) { ready[kind] = item; return }
        }
      }))
    })
    .catch(() => {})            // no stock or offline: the app's own cats are used
    .finally(() => { pending = null })
  return pending
}

// The cat for this result: the preloaded one, waiting at most `ms` if it is still on its way.
export async function takeCat(kind, ms = 1200) {
  if (!ready[kind] && pending) await Promise.race([pending, new Promise(r => setTimeout(r, ms))])
  const item = ready[kind]
  ready[kind] = null
  if (item) remember(kind, item.id)
  return item
}
