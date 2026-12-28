// The medals' pictures, fetched here once and kept for as long as the app is open. A medal drawn from
// its plain address stays an empty disc when that one request fails or is slow, so: several tries, one
// copy for every place that draws it, and a paw on the disc until it's there (BadgeArt).
import { useEffect, useState } from 'react'

// The picture of each badge (tools/cut_badges.py and tools/cut_art.py cut them from the Nano Banana sheets)
const URLS = Object.fromEntries(Object.entries(
  import.meta.glob('./art/*.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.slice(6, -5), url]))

const ready = {}                         // id → blob: address, on the phone already
const asked = {}                         // id → the promise of it
const PATIENCE = 12000                   // ms for one try: a request that hangs is given up, and asked again
const WAITS = [500, 1500, 4000, 8000, 15000]

export const hasPhoto = id => !!URLS[id]
export const photoNow = id => ready[id] || null

async function fetchPhoto(url) {
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), PATIENCE)
  try {
    const r = await fetch(url, { signal: stop.signal })
    if (!r.ok) throw new Error(`picture ${r.status}`)
    const blob = await r.blob()
    if (!blob.type.startsWith('image/')) throw new Error('not a picture')      // a page in its place
    return URL.createObjectURL(blob)
  } finally { clearTimeout(late) }
}

// a pause that ends early when the phone is back online
const pause = ms => new Promise(go => {
  const done = () => { clearTimeout(id); window.removeEventListener('online', done); go() }
  const id = setTimeout(done, ms)
  window.addEventListener('online', done)
})

// The picture's address once it's here, or null after the last try (a later call starts again)
export function loadPhoto(id) {
  if (ready[id] || !URLS[id]) return Promise.resolve(ready[id] || null)
  return asked[id] ||= (async () => {
    for (let i = 0; ; i++) {
      try { return (ready[id] = await fetchPhoto(URLS[id])) } catch {
        if (i >= WAITS.length) { delete asked[id]; return null }
        await pause(WAITS[i])
      }
    }
  })()
}

export function usePhoto(id) {
  const [, redraw] = useState(0)
  useEffect(() => {
    if (ready[id] || !URLS[id]) return
    let live = true
    loadPhoto(id).then(url => { if (live && url) redraw(n => n + 1) })
    return () => { live = false }
  }, [id])
  return photoNow(id)
}

// Quietly, a few at a time, so the medals of the next tab are there before it's opened
export async function loadSoon(ids) {
  if (navigator.connection?.saveData) return
  const queue = ids.filter(id => URLS[id] && !ready[id])
  const worker = async () => { while (queue.length) await loadPhoto(queue.shift()) }
  await Promise.all([worker(), worker(), worker()])
}
