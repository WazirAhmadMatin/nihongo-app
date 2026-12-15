// Questions for the alphabet course, built in the app from the course data.
// A question: { type, item, choices, answer } (choices are strings; write questions have none).
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
const sample = (a, n) => shuffle(a).slice(0, n)
const real = it => !it.r.startsWith('(')                       // っ and ー have no sound of their own
const isKata = s => /[゠-ヿ]/.test(s)

// Kana that are easy to mix up with this one come first among the wrong answers
function distractors(item, pool, key, n, lookAlike = []) {
  const want = key(item)
  const groups = lookAlike.filter(g => [...g].includes(item.k))
  const near = pool.filter(x => groups.some(g => [...g].includes(x.k)))
  const sameScript = pool.filter(x => isKata(x.k) === isKata(item.k))
  const out = [], seen = new Set([want])
  for (const x of [...shuffle(near), ...shuffle(sameScript), ...shuffle(pool)]) {
    const v = key(x)
    if (x === item || !v || seen.has(v) || x.r === item.r) continue
    seen.add(v); out.push(v)
    if (out.length >= n) break
  }
  return out
}

function choice(item, pool, key, look, n = 3) {
  const ch = shuffle([key(item), ...distractors(item, pool, key, n, look)])
  return { choices: ch, answer: ch.indexOf(key(item)) }
}

// Long vowels and double consonants: the same word with the length or the pause changed
function lengthVariants(r) {
  const out = new Set()
  const plain = r.replace(/ā/g, 'a').replace(/ī/g, 'i').replace(/ū/g, 'u').replace(/ē/g, 'e').replace(/ō/g, 'o')
  if (plain !== r) out.add(plain)
  out.add(r.replace(/([kstpgdbcf])\1/, '$1'))                     // kitte → kite
  const m = r.match(/[aiueo]/g)
  if (m) out.add(r.replace(/([aiueo])(?!.*[aiueo])/, (v) => ({ a: 'ā', i: 'ī', u: 'ū', e: 'ē', o: 'ō' })[v]))
  if (!/(.)\1/.test(r)) out.add(r.replace(/([aiueo])([kstpgdbc])/, '$1$2$2'))
  out.delete(r)
  return [...out].slice(0, 3)
}

export function question(type, item, pool, look) {
  const q = { type, item }
  if (type === 'read') return { ...q, ...choice(item, pool.filter(real), x => x.r, look) }
  if (type === 'listen' || type === 'find' || type === 'look') return { ...q, ...choice(item, pool.filter(real), x => x.k, look) }
  if (type === 'word') return { ...q, ...choice(item, pool.filter(x => !x.rare), x => x.word.r, look) }
  if (type === 'long') {
    const ch = shuffle([item.word.r, ...lengthVariants(item.word.r)])
    return { ...q, choices: ch, answer: ch.indexOf(item.word.r) }
  }
  return q                                                        // write
}

// Which kinds of question suit this item
export function typesFor(item, kind) {
  if (kind === 'extra' && !item.snd) return ['long']
  const t = []
  if (real(item)) t.push('read', 'listen', 'find')
  if (!item.rare) t.push('word')
  if (item.write) t.push('write')
  return t
}

// The quiz at the end of a lesson: each item twice in different ways (write once or twice),
// in a mixed order, never the same item twice in a row
export function lessonQuiz(lesson, pool, look) {
  const items = lesson.items
  const qs = []
  let writes = 0
  items.forEach((it, i) => {
    let types = typesFor(it, lesson.kind).filter(t => t !== 'write')
    const per = lesson.kind === 'learn' ? 2 : 1
    const order = shuffle(types)
    order.slice(0, per).forEach(t => qs.push(question(t, it, pool, look)))
    if (it.write && writes < 2 && i % 2 === 0) { qs.push(question('write', it, pool, look)); writes++ }
  })
  const cap = lesson.kind === 'learn' ? 12 : 14
  return spread(shuffle(qs).slice(0, Math.max(cap, items.length)))
}

// A checkpoint, a final test or a practice round over a set of items
export function mixedQuiz(items, pool, look, count, only = null) {
  const qs = []
  const picks = shuffle(items.filter(it => (only ? typesFor(it).includes(only) : typesFor(it).length)))
  for (let i = 0; qs.length < count && picks.length; i++) {
    const it = picks[i % picks.length]
    const types = only ? [only] : typesFor(it).filter(t => t !== 'write' || Math.random() < 0.15)
    if (!types.length) continue
    qs.push(question(types[Math.floor(Math.random() * types.length)], it, pool, look))
    if (i > count * 4) break
  }
  return spread(qs)
}

// Look-alike drill: a kana from a look-alike group, the choices from the same group
export function lookQuiz(items, look, count) {
  const have = new Map(items.map(it => [it.k, it]))
  // groups with at least two different sounds (カ and か sound the same: no question there)
  const groups = look.map(g => [...g].filter(c => have.has(c))).filter(g => new Set(g.map(c => have.get(c).r)).size >= 2)
  if (!groups.length) return []
  const qs = []
  for (let i = 0; qs.length < count && i < count * 5; i++) {
    const g = groups[Math.floor(Math.random() * groups.length)]
    const item = have.get(g[Math.floor(Math.random() * g.length)])
    const rest = shuffle(g.filter(c => c !== item.k && have.get(c).r !== item.r)).slice(0, 3)
    if (!rest.length) continue
    const ch = shuffle([item.k, ...rest])
    qs.push({ type: Math.random() < 0.5 ? 'look' : 'listen', item, choices: ch, answer: ch.indexOf(item.k) })
  }
  return qs
}

function spread(qs) {
  // no item twice in a row when it can be helped
  const out = [...qs]
  for (let i = 1; i < out.length; i++) {
    if (out[i].item === out[i - 1].item) {
      const j = out.findIndex((q, n) => n > i && q.item !== out[i - 1].item)
      if (j > 0) [out[i], out[j]] = [out[j], out[i]]
    }
  }
  return out
}

export { shuffle, sample }
