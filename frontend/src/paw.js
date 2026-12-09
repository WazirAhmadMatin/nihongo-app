// Paw points for a finished quiz; the same rule as backend rewards.quiz_paw.
// 75% earns the base unit (16), every 5% more adds one. Length and timer scale it in quarters,
// so the result is always a whole number.
export const PAW_UNIT = 16, PAW_FROM = 75

const lengthQuarters = total => total >= 20 ? 5 : total >= 10 ? 4 : 2          // ×1¼, ×1, ×½
const speedQuarters = secs => !secs ? 1 : secs <= 5 ? 5 : secs <= 10 ? 4 : secs <= 15 ? 3 : secs <= 20 ? 2 : 1

export function quizPaw(pct, total, secs) {
  if (!total || pct < PAW_FROM) return null
  const base = PAW_UNIT * (1 + Math.floor((Math.min(pct, 100) - PAW_FROM) / 5))
  const afterLen = Math.floor(base * lengthQuarters(total) / 4)
  const points = Math.floor(afterLen * speedQuarters(secs) / 4)
  return { points, base, length: afterLen - base, speed: points - afterLen }
}
