// Our cat in a moment, from an 8-frame strip (src/assets/sprites, cut by tools/cut_art.py from
// Matin's Nano Banana sheets) played with CSS steps(): no player, no video, about 65 KB each.
//   wave     hello (welcome, first run)          jump  a right answer
//   oops     head tilt, then a wave (wrong)      dance with a 合格 stamp (lesson or quiz done)
//   lantern  the streak kept today               nap   on a cushion (out of hearts)
//   lazy     on its back, tail swishing (nothing to do here)
//   Home, by the time of day: stretch (morning), desk (study), tea (evening), sleep (night),
//   books (asleep on the books: the day's plan done)
//   door     opens a glowing gate (levels opened)    cable   tangled in a cable (can't connect)
//   search   magnifying glass (nothing found)
//   listen   headphones, swaying to the line (See it in anime): 16 frames, so it moves more smoothly
//   sit      the lantern cat sitting, facing us, blinking (kanji town): 4 frames
// once: plays one time and stops on the last frame (answers); otherwise it loops.
// frame: one frame of the strip, standing still (the grammar lessons' manga).
// "Reduce motion": one still frame, no animation. Decorative unless given alt.
// <CatSprite name="dance" size={120} />
const URLS = Object.fromEntries(Object.entries(
  import.meta.glob('./assets/sprites/*.webp', { eager: true, query: '?url', import: 'default' }),
).map(([path, url]) => [path.split('/').pop().slice(0, -5), url]))

// How long one run takes (s), and which frame stands for the whole moment when nothing moves
const RUN = { wave: 1.2, jump: 0.9, oops: 1.3, dance: 1.1, lantern: 1.6, nap: 2.4, lazy: 1.8,
  books: 2.4, desk: 2, stretch: 1.6, tea: 2, sleep: 2.4, door: 1.4, cable: 1.6, search: 1.8, listen: 2.4, sit: 2.6 }
const STILL = { wave: 5, jump: 4, oops: 2, dance: 3, lantern: 4, nap: 3, lazy: 2,
  books: 3, desk: 4, stretch: 7, tea: 4, sleep: 3, door: 7, cable: 2, search: 6, listen: 0, sit: 0 }
// Frames in a strip: 8 unless the sheet was a grid (tools/cut_art.py GRIDS)
const FRAMES = { listen: 16, sit: 4 }

export const hasSprite = name => !!URLS[name]

export default function CatSprite({ name, size = 120, once = false, frame = null, alt = '', className = '' }) {
  const url = URLS[name]
  if (!url) return null
  const style = {
    '--s': `${size}px`, '--img': `url(${url})`, '--t': `${RUN[name] || 1.2}s`,
    '--n': once ? 1 : 'infinite', '--still': -(STILL[name] ?? 0), '--f': FRAMES[name] || 8,
  }
  if (frame != null) Object.assign(style, { animation: 'none', backgroundPositionX: `${-frame * size}px` })
  return <span className={`cat-sprite ${className}`} style={style}
    role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} />
}

// Fetch strips before they are needed (the quiz asks for jump and oops when it opens), so the
// first answer's cat shows at once instead of popping in.
export function preloadSprites(...names) {
  for (const n of names) if (URLS[n]) { const i = new Image(); i.src = URLS[n] }
}
