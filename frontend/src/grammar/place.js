// How far a long lesson went, kept on this phone, so it can be left and taken up again at the same part.
// parts: the point ids of each part, in order. { i: the part to go on with, right, missed }
const key = id => `grammarPlay:${id}`
export function savedPlace(id, parts) {
  try {
    const x = JSON.parse(localStorage.getItem(key(id)))
    const ids = [...x.right, ...x.missed], before = parts.slice(0, x.i).flat()
    return x.i > 0 && x.i < parts.length && ids.length === before.length && before.every(p => ids.includes(p)) ? x : null
  } catch { return null }
}
export function keepPlace(id, i, score) {
  try { localStorage.setItem(key(id), JSON.stringify({ i, ...score })) } catch { /* storage off */ }
}
export function forgetPlace(id) { try { localStorage.removeItem(key(id)) } catch { /* storage off */ } }
