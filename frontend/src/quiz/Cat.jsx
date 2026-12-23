// Our cat's face (from the Nano Banana face sheet, cut by tools/cut_cat.py), by mood:
// 'hello', 'proud', 'unsure', 'cry', 'sleep', 'purr', 'surprised'.
const FACES = Object.fromEntries(Object.entries(
  import.meta.glob('../badges/cat/{happy,smile,surprised,proud,sleepy,purr,sad}.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.split('/').pop().slice(0, -5), url]))
const BY_MOOD = { hello: 'happy', proud: 'proud', unsure: 'sleepy', cry: 'sad', sleep: 'smile', purr: 'purr', surprised: 'surprised' }

// Just the face, for the mascot around the app.
export function CatFace({ mood = 'hello', size = 120, className = '' }) {
  return <img className={`cat-face cat-${mood} ${className}`} src={FACES[BY_MOOD[mood] || 'happy']} width={size}
    height={size} alt="" aria-hidden="true" draggable={false} style={{ objectFit: 'contain' }} />
}

export default function Cat({ mood, caption }) {
  return (
    <figure className={`cat cat-${mood}`}>
      <CatFace mood={mood} size={170} />
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}
