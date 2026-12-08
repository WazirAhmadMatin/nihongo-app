// Random cat GIF for the quiz results screen.
//
// First choice: a GIPHY cat from the server's stock (see backend/gifs.py), fetched
// and preloaded while the quiz runs (catStock.js), so it appears at once.
// If there is none, the app's own GIFs below are used.
//
// GIFs live in src/assets/cats/win/ and src/assets/cats/lose/. Vite finds every
// .gif/.webp there at build time, so adding a cat means dropping a file in the
// folder: no list to edit. The file name gives the alt text: "dance-01.gif"
// becomes "a dancing cat". See CAT_ANIMATION_GUIDE.md.
//
// One cat is picked when a result is shown (not on every render), never the same
// one twice in a row within a category when there is a choice. If a category has
// no GIFs, or a GIF fails to load, the drawn cat (Cat.jsx) is shown instead.
import { useEffect, useRef, useState } from 'react'
import { prefetchCats, takeCat } from './catStock'
import Cat from './Cat'
import { useT } from '../i18n'
import { api } from '../api'

const urls = folder => Object.entries(folder)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([path, url]) => ({ url, name: path.split('/').pop().replace(/\.\w+$/, '') }))

export const CATS = {
  win:  urls(import.meta.glob('../assets/cats/win/*.{gif,webp}',  { eager: true, query: '?url', import: 'default' })),
  lose: urls(import.meta.glob('../assets/cats/lose/*.{gif,webp}', { eager: true, query: '?url', import: 'default' })),
}

// First word of the file name -> what the cat is doing.
const KIND = {
  en: { dance: 'a dancing cat', happy: 'a happy cat', jump: 'a cat jumping for joy', jumping: 'a cat jumping for joy',
        party: 'a party cat', celebration: 'a celebrating cat', smile: 'a smiling kitten', excited: 'an excited cat',
        angry: 'an angry cat', grumpy: 'a grumpy cat', crying: 'a crying cat', sad: 'a sad cat',
        disappointed: 'a disappointed cat', frustrated: 'a frustrated cat' },
  fa: { dance: 'گربه‌ای که می‌رقصد', happy: 'گربه‌ای شاد', jump: 'گربه‌ای که از خوشحالی می‌پرد', jumping: 'گربه‌ای که از خوشحالی می‌پرد',
        party: 'گربه‌ای در جشن', celebration: 'گربه‌ای که جشن گرفته', smile: 'بچه‌گربه‌ای خندان', excited: 'گربه‌ای هیجان‌زده',
        angry: 'گربه‌ای عصبانی', grumpy: 'گربه‌ای بداخلاق', crying: 'گربه‌ای که گریه می‌کند', sad: 'گربه‌ای غمگین',
        disappointed: 'گربه‌ای ناامید', frustrated: 'گربه‌ای کلافه' },
}
export const altFor = (name, kind, lang) =>
  KIND[lang]?.[name.split('-')[0]] ?? (lang === 'fa' ? (kind === 'win' ? 'گربه‌ای شاد' : 'گربه‌ای غمگین') : (kind === 'win' ? 'a happy cat' : 'a sad cat'))

// Last cat shown per category, kept across results (and across visits when storage works).
const last = { win: null, lose: null }
function remembered(kind) {
  try { return localStorage.getItem(`lastCat:${kind}`) ?? last[kind] } catch { return last[kind] }
}
function remember(kind, url) {
  last[kind] = url
  try { localStorage.setItem(`lastCat:${kind}`, url) } catch { /* storage off: memory is enough */ }
}

// Pick a cat. `skip` are cats that failed to load (never retried); `avoid` is the
// one shown last time, left out whenever there is another to choose.
export function pickCat(kind, skip = [], avoid = remembered(kind), rand = Math.random) {
  const all = CATS[kind] || []
  let pool = all.filter(c => !skip.includes(c.url))
  if (pool.length > 1) pool = pool.filter(c => c.url !== avoid)
  if (!pool.length) return null
  const cat = pool[Math.floor(rand() * pool.length)]
  remember(kind, cat.url)
  return cat
}

// mood: 'proud' | 'unsure' | 'cry'  (the drawn cat's face, used as the last fallback)
// Order: a GIPHY cat preloaded during the quiz → the app's own GIFs → the drawn cat.
export default function ResultCat({ win, mood, caption }) {
  const { lang } = useT()
  const kind = win ? 'win' : 'lose'
  const [cat, setCat] = useState(null)        // { url, alt, giphy } once chosen; null while choosing
  const [drawn, setDrawn] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const failed = useRef([])
  const before = useRef(remembered(kind))     // the local cat from the previous result
  const chosen = useRef(false)

  function showLocal(skip = []) {
    const c = pickCat(kind, skip, before.current)
    if (c) setCat({ url: c.url, alt: altFor(c.name, kind, lang), local: c })
    else setDrawn(true)
  }

  // Chosen once, when this result is shown. A new result mounts a new ResultCat.
  useEffect(() => {
    if (chosen.current) return
    chosen.current = true
    takeCat(kind).then(item => {
      if (item) setCat({ url: item.webp, gif: item.gif, alt: item.title || altFor('', kind, lang), giphy: true })
      else showLocal()
      prefetchCats()                          // get the next result's cats ready
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function broken() {
    setLoaded(false)
    if (cat.giphy && cat.gif && cat.url !== cat.gif) return setCat({ ...cat, url: cat.gif })   // WebP refused: try the GIF
    if (cat.local) failed.current.push(cat.local.url)
    showLocal(failed.current)
  }

  if (drawn) return <Cat mood={mood} caption={caption} />

  return (
    <figure className={`cat gif-cat ${win ? 'is-win' : 'is-lose'}`}>
      <div className={`gif-frame ${loaded ? 'is-loaded' : ''}`}>
        {cat && <img key={cat.url} src={cat.url} alt={cat.alt}
          width="240" height="240" decoding="async"
          onLoad={() => { setLoaded(true); api.event('gif', cat.gif || cat.url) }} onError={broken} />}
      </div>
      {cat?.giphy && <div className="giphy-credit">Powered by GIPHY</div>}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  )
}
