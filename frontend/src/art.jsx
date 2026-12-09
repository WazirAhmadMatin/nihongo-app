// The app's pictures (cut from the Nano Banana sheets by tools/cut_art.py): our cat in each
// moment, and small icons. <Art id="done" size={120} />
const URLS = Object.fromEntries(Object.entries(
  import.meta.glob('./art/*.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.slice(6, -5), url]))

export const artUrl = id => URLS[id] || null

export function Art({ id, size = 96, alt = '', className = '', style }) {
  if (!URLS[id]) return null
  return <img className={`art ${className}`} src={URLS[id]} width={size} height={size} alt={alt}
    loading="lazy" decoding="async" draggable={false} style={style} />
}

// The home cat's moment of the day
export function sceneFor(hour, { done = false, error = false } = {}) {
  if (error) return 'offline'
  if (hour < 5 || hour >= 22) return 'home_night'
  if (done) return 'done'
  if (hour < 11) return 'home_morning'
  if (hour < 14) return 'home_lunch'
  if (hour < 18) return 'home_study'
  return 'home_evening'
}
