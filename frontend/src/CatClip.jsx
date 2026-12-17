// A short moving cat (public/cats, cut from green-screen clips by tools/cut_clips.py): the cat at
// its desk (Home) and opening the door (levels open). The other moments are CatSprite strips.
// Chrome and Android play a tiny see-through WebM; Apple's WebKit can't show WebM
// transparency, so it gets the animated WebP. Reduced motion: the last frame, still.
import { useState } from 'react'

const BASE = `${import.meta.env.BASE_URL}cats/`
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
const APPLE = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Android|Edg\//.test(ua)
const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }
export const LOOPS = new Set(['cat_desk'])

export default function CatClip({ name, size = 120, className = '', alt = '' }) {
  const [img, setImg] = useState(APPLE || still())
  const loop = LOOPS.has(name)
  const style = { width: size, height: size }
  if (img) {
    const src = still() ? `${BASE}${name}_end.webp` : `${BASE}${name}.webp`
    return <img className={`cat-clip ${className}`} src={src} width={size} height={size} alt={alt} draggable={false} style={style} />
  }
  return (
    <video className={`cat-clip ${className}`} src={`${BASE}${name}.webm`} poster={`${BASE}${name}_end.webp`}
      width={size} height={size} style={style} autoPlay muted playsInline loop={loop} disablePictureInPicture
      aria-label={alt || undefined} aria-hidden={alt ? undefined : true} onError={() => setImg(true)} />
  )
}
