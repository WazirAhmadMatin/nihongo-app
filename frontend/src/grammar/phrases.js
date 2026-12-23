// Where a line of Japanese may end: between phrases, never inside a word (たく/さん).
// The method and phrases.json (its Japanese weights) are from BudouX, © Google, Apache License 2.0 (github.com/google/budoux).
// Copied here because the package brings its other languages and an HTML parser along: 140 kB instead of 9.
import weights from './phrases.json'

const all = Object.values(weights).reduce((sum, group) => Object.values(group).reduce((a, b) => a + b, sum), 0)
const WINDOWS = { UW1: [-3, -2], UW2: [-2, -1], UW3: [-1, 0], UW4: [0, 1], UW5: [1, 2], UW6: [2, 3],
  BW1: [-2, 0], BW2: [-1, 1], BW3: [0, 2], TW1: [-3, 0], TW2: [-2, 1], TW3: [-1, 2], TW4: [0, 3] }
const known = new Map()

/** The places in the text where a new phrase starts */
export function phraseStarts(text) {
  if (known.has(text)) return known.get(text)
  const starts = new Set()
  for (let i = 1; i < text.length; i++) {
    let score = -all
    for (const [name, [a, b]] of Object.entries(WINDOWS)) if (i + a >= 0) score += 2 * (weights[name]?.[text.slice(i + a, i + b)] || 0)
    if (score > 0) starts.add(i)
  }
  known.set(text, starts)
  return starts
}
