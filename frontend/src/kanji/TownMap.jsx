// The kanji town: the kanji map as a walk up a stone path through Matin's illustrated town (a Nano Banana
// picture, art/ui/kanji-town.jpg, cut into tiles by tools/cut_art.py town). Every kanji in course order is a
// stepping stone on the path, every lesson of 5 starts at a stone lantern, and a wooden sign marks where
// a JLPT level begins. The street repeats as many times as the course needs (5 lessons per street), and
// the road ends under Mount Fuji. Only the streets near the screen are drawn, and their tiles load lazily.
//
//   done     teal stone with a check (a gold star once mastered)
//   current  the gold stone, with our cat holding a lantern beside it
//   next     the rest of the next lesson: pale stones with a gold rim
//   locked   grey stones with a padlock (they still open their kanji page)
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n'
import CatSprite from '../CatSprite'
import Icon from '../Icon'
import sky from '../assets/town/sky.webp'
import street1 from '../assets/town/street-1.webp'
import street2 from '../assets/town/street-2.webp'
import street3 from '../assets/town/street-3.webp'
import street4 from '../assets/town/street-4.webp'

// The picture: 1024 x 4096. The street is the part below CUT (the sky with Fuji is above it), in 4 tiles.
const IW = 1024, IH = 4096, CUT = 992, SH = IH - CUT
const TILES = [street1, street2, street3, street4]
const LESSON = 5
const PER = LESSON + 1                  // stops per lesson: the lantern, then its 5 kanji
const STOPS = 30                        // stops per street: 5 lessons

// The middle of the stone path, traced by hand in the picture's pixels, from the torii at the bottom up to
// the terraces. It leaves the top of the street where it enters the bottom (x ≈ 510), so streets stack.
const TRACE = [[510, 4096], [495, 3990], [460, 3880], [425, 3760], [410, 3650], [450, 3560], [500, 3480],
  [530, 3420], [610, 3370], [670, 3300], [690, 3230], [670, 3160], [630, 3100], [560, 3060], [460, 3010],
  [360, 2950], [300, 2880], [290, 2800], [320, 2740], [400, 2690], [500, 2650], [590, 2600], [645, 2540],
  [655, 2470], [620, 2410], [560, 2365], [480, 2325], [400, 2280], [320, 2220], [240, 2150], [190, 2090],
  [200, 2035], [330, 2010], [480, 1975], [600, 1900], [700, 1820], [770, 1740], [800, 1670], [780, 1610],
  [730, 1560], [640, 1500], [540, 1440], [430, 1425], [330, 1420], [260, 1370], [225, 1300], [250, 1230],
  [330, 1180], [420, 1130], [490, 1080], [520, 1024], [510, 980]]

// STOPS points spaced evenly along a smooth curve through TRACE, as [x %, y %] of a street
const SPOTS = (() => {
  const P = TRACE, dense = []
  for (let i = 0; i < P.length - 1; i++) {          // Catmull-Rom through the traced points
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]
    for (let t = 0; t < 1; t += 0.1) {
      const t2 = t * t, t3 = t2 * t
      const f = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
        + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)
      dense.push([f(0), f(1)])
    }
  }
  dense.push(P[P.length - 1])
  const len = [0]
  for (let i = 1; i < dense.length; i++) len.push(len[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
  const total = len[len.length - 1], out = []
  let j = 0
  for (let n = 0; n < STOPS; n++) {
    const want = ((n + 0.5) / STOPS) * total
    while (len[j + 1] < want) j++
    const f = (want - len[j]) / (len[j + 1] - len[j] || 1)
    const x = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f, y = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f
    out.push([(100 * x) / IW, (100 * (y - CUT)) / SH])
  }
  return out
})()

const haptic = () => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light') } catch { /* outside Telegram */ } }

const LEVEL = { 5: 'N5', 4: 'N4', 3: 'N3', 2: 'N2', 1: 'N1', 0: 'Other' }
const stopOf = k => Math.floor(k / LESSON) * PER + 1 + (k % LESSON)

// Where each level's road begins: N5 at the start, then each level once the last kanji of the level
// before it is behind (the course mixes levels in the book units, then goes level by level).
function levelStarts(lv) {
  const out = [[0, 'N5']]
  for (const [prev, code] of [['5', '4'], ['4', '3'], ['3', '2'], ['2', '1'], ['1', '0']]) {
    const k = lv.lastIndexOf(prev) + 1
    if (k > 0 && k < lv.length && k > out[out.length - 1][0]) out.push([k, LEVEL[code]])
  }
  return out
}

export default function TownMap({ o, s, onOpen, go, onPractice, tools }) {
  const [tray, setTray] = useState(false)
  const { num, lang } = useT()
  const chars = useMemo(() => [...o.order], [o.order])
  const signs = useMemo(() => levelStarts(o.lv), [o.lv])
  const signAt = useMemo(() => new Map(signs), [signs])
  const lessons = Math.ceil(chars.length / LESSON)
  const streets = Math.ceil((lessons * PER) / STOPS)
  const here = o.states.indexOf('0')                 // the first kanji not learned yet (-1: all learned)
  const nextSet = useMemo(() => new Set((o.next || []).map(x => x.kanji)), [o.next])
  const hereLesson = here < 0 ? lessons : Math.floor(here / LESSON)
  const hereStreet = here < 0 ? streets - 1 : Math.floor(stopOf(here) / STOPS)

  // the level the walker is in, and its real progress
  const level = here < 0 ? 'N1' : [...signs].reverse().find(([k]) => k <= here)[1]
  const lvl = o.levels.find(l => l.level === level) || o.levels[0]

  // draw only the streets near the screen
  const [near, setNear] = useState(() => new Set([hereStreet - 1, hereStreet, hereStreet + 1]))
  const road = useRef(null)
  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setNear(new Set([...Array(streets).keys()])); return }
    const io = new IntersectionObserver(entries => setNear(prev => {
      const next = new Set(prev)
      for (const e of entries) { const i = +e.target.dataset.i; if (e.isIntersecting) next.add(i); else next.delete(i) }
      return next
    }), { rootMargin: '120% 0px' })
    road.current.querySelectorAll('.kt-street').forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [streets])

  // open where the walker stands (again when fresh data moves the walker, until the reader scrolls)
  const hereEl = useRef(null)
  const touched = useRef(false)
  useEffect(() => {
    const t = () => { touched.current = true }
    window.addEventListener('touchstart', t, { passive: true }); window.addEventListener('wheel', t, { passive: true })
    return () => { window.removeEventListener('touchstart', t); window.removeEventListener('wheel', t) }
  }, [])
  useLayoutEffect(() => {
    if (!touched.current) (hereEl.current || road.current?.querySelector('.kt-sky'))?.scrollIntoView?.({ block: 'center', behavior: 'instant' })
  }, [here])

  const blocked = o.lesson_blocked
  const startLesson = () => { haptic(); go({ name: 'lesson' }) }
  let cta = null
  if (here >= 0) {
    if (blocked === 'backlog' || (blocked && o.due)) cta = { label: s.startReview, act: () => go({ name: 'review' }) }
    else if (blocked) cta = { label: s.townTomorrow, act: onPractice, quiet: true }
    else cta = { label: s.townContinue, ch: chars[here], act: startLesson }
  }

  const stone = (k, x, y) => {
    const st = o.states[k]
    const ch = chars[k]
    const cls = st !== '0' ? (st === '1' ? 'is-done' : 'is-done is-star') : k === here ? 'is-here' : nextSet.has(ch) ? 'is-next' : 'is-locked'
    const sign = signAt.get(k)
    const side = x > 50 ? 'is-left' : 'is-right'
    return (
      <div key={k} className="kt-spot" style={{ left: `${x}%`, top: `${y}%` }}>
        {sign && <span className={`kt-sign ${side}`} style={{ '--lv': `var(--${sign === 'Other' ? 'MY' : sign})` }}>{sign === 'Other' ? '+' : sign}</span>}
        <button ref={k === here ? hereEl : null} className={`kt-stone ${cls}`} lang="ja"
          onClick={() => { haptic(); onOpen(ch) }}
          aria-label={`${ch}: ${s.states[['new', 'learning', 'mastered', 'locked'][+st]]}`}>
          <span className="jp">{ch}</span>
          {st !== '0' && <i className="kt-badge" aria-hidden="true">{st === '1' ? '✓' : '★'}</i>}
          {st === '0' && k !== here && !nextSet.has(ch) && <i className="kt-badge is-lock" aria-hidden="true"><Icon name="lock" size={10} /></i>}
        </button>
        {k === here && <CatSprite name="lantern" size={66} className={`kt-cat ${side}`} />}
      </div>
    )
  }

  const lantern = (L, x, y) => {
    const lit = L <= hereLesson
    const now = L === hereLesson && !blocked && here >= 0
    const Tag = now ? 'button' : 'div'
    return (
      <div key={`L${L}`} className="kt-spot" style={{ left: `${x}%`, top: `${y}%` }}>
        <Tag className={`kt-lantern ${lit ? 'is-lit' : ''} ${now ? 'is-now' : ''}`} {...(now ? { onClick: startLesson } : {})}>
          <svg viewBox="0 0 40 52" aria-hidden="true">
            <path className="tl-roof" d="M4 15 L20 4 L36 15 Z" />
            <rect className="tl-box" x="10" y="16" width="20" height="16" rx="2" />
            <rect className="tl-light" x="14" y="19" width="12" height="10" rx="1.5" />
            <rect className="tl-post" x="16" y="32" width="8" height="12" />
            <rect className="tl-roof" x="9" y="44" width="22" height="5" rx="1.5" />
          </svg>
          <span className="kt-lesson">{s.townLesson(num(L + 1))}</span>
        </Tag>
      </div>
    )
  }

  const street = i => {
    const items = []
    for (let n = 0; n < STOPS; n++) {
      const stop = i * STOPS + n
      const L = Math.floor(stop / PER), r = stop % PER
      if (L >= lessons) break
      const [x, y] = SPOTS[n]
      if (r === 0) items.push(lantern(L, x, y))
      else if (L * LESSON + r - 1 < chars.length) items.push(stone(L * LESSON + r - 1, x, y))
    }
    return items
  }

  return (
    <section className="kt">
      <header className="kt-bar">
        <div className="kt-bar-main">
          <b>{s.title}</b>
          <span className="kt-chip" style={{ '--lv': `var(--${level === 'Other' ? 'MY' : level})` }}>{level === 'Other' ? '+' : level}</span>
          <span className="kt-count">{num(lvl.learned)} / {num(lvl.total)}</span>
        </div>
        {o.due > 0 && <button className="kt-review" onClick={() => { haptic(); go({ name: 'review' }) }}>{s.townReview(num(o.due))}</button>}
        <button className={`kt-more ${tray ? 'is-on' : ''}`} onClick={() => setTray(v => !v)} aria-expanded={tray} aria-label={s.townMore}>
          <Icon name="search" size={18} />
        </button>
        <span className="kt-progress" aria-hidden="true"><i style={{ width: `${(100 * lvl.learned) / Math.max(1, lvl.total)}%` }} /></span>
        {tray && <div className="kt-tray">{tools}</div>}
      </header>

      <div className="kt-road" ref={road} dir="ltr">
        {Array.from({ length: streets }, (_, i) => (
          <div key={i} className="kt-street" data-i={i}>
            {near.has(i) && <>
              <div className="kt-tiles" aria-hidden="true">
                {TILES.map(src => <img key={src} src={src} width={IW} height={SH / TILES.length} alt="" loading="lazy" decoding="async" />)}
              </div>
              {street(i)}
            </>}
          </div>
        ))}
        <div className="kt-sky">
          <img src={sky} width={IW} height={CUT} alt="" loading="lazy" decoding="async" />
          <p className="kt-goal" dir="auto" lang={lang}>{s.townGoal(num(chars.length))}</p>
        </div>
      </div>

      {cta && (
        <div className="kt-go-wrap">
          <button className={`btn kt-go ${cta.quiet ? 'is-quiet' : ''}`} onClick={cta.act}>
            <span>{cta.label}{cta.ch && <span className="jp" lang="ja"> {cta.ch}</span>}</span>
            <Icon name="chev" size={20} className="kt-go-chev" />
          </button>
        </div>
      )}
    </section>
  )
}
