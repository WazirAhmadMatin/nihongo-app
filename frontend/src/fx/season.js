// What the town on Today (home/Town.jsx) looks like now: the season of Japan's calendar and the hour, by the phone's clock.
// weather: snow, petals, rain, leaves, fireflies or '' (only light). warm: 0 to 1, how low the sun is.
const MONTHS = ['snow', 'snow', 'petals', 'petals', '', 'rain', 'fireflies', 'fireflies', '', 'leaves', 'leaves', 'snow']
const SEASONS = { snow: 'winter', petals: 'spring', leaves: 'autumn' }

export function sceneOf(date = new Date()) {
  const weather = MONTHS[date.getMonth()], hour = date.getHours() + date.getMinutes() / 60
  const near = at => Math.max(0, 1 - Math.abs(hour - at) / 1.6)
  return { weather, season: SEASONS[weather] || 'summer', warm: Math.max(near(6), near(17.5)) }
}
