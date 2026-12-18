// The kanji town: the kanji map as a walk up the stone path of Matin's illustrated town (a Nano Banana picture,
// art/ui/kanji-town.jpg, cut into tiles by `python tools/cut_art.py town`). It shows only the stretch of the
// road around the learner: the last kanji learned, this lesson (a paper lantern, then its 5 kanji, the first
// one gold with our cat), and the next lesson as a preview. Wooden signs at the torii (kanji learned) and at
// the temple (kanji ahead) open the full list. The town sits in its own box between the panes and the tab
// bar, so the Continue button and the top bar never cover the page or Telegram's buttons.
//
//   done     teal stone with a check (a gold star once mastered)
//   current  the gold stone; our lantern cat walks up the road and sits on its own spot just before it
//   next     the rest of this lesson: pale stones with a gold rim
//   locked   the next lesson: grey stones with a padlock (they still open their kanji page)
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n'
import CatSprite from '../CatSprite'
import Icon from '../Icon'
import sky from '../assets/town/sky.webp'
import street1 from '../assets/town/street-1.webp'
import street2 from '../assets/town/street-2.webp'
import street3 from '../assets/town/street-3.webp'
import street4 from '../assets/town/street-4.webp'

// The picture: 1024 x 4096, in 5 tiles from the top (heights in picture pixels)
const IW = 1024, IH = 4096
const TILES = [[sky, 992], [street1, 776], [street2, 776], [street3, 776], [street4, 776]]
const LESSON = 5
const PAST = 3                          // learned kanji shown before this lesson

// The middle of the stone path, traced by hand in picture pixels, bottom to top. Only the open stretches:
// the torii, the rails and crossing, the station and the red bridge are left out, so no stone sits on them.
const RUNS = [
  [[450, 3560], [500, 3480], [530, 3420], [610, 3370], [670, 3300], [690, 3230], [670, 3160], [630, 3100],
    [560, 3060], [460, 3010], [360, 2950], [300, 2880], [290, 2800], [320, 2740], [400, 2690], [500, 2650],
    [590, 2600], [645, 2540], [655, 2470], [620, 2410], [560, 2365], [480, 2325], [420, 2290]],
  [[700, 1770], [745, 1730], [780, 1690], [795, 1645], [780, 1600]],
  [[300, 1400], [265, 1375], [235, 1315], [250, 1255], [315, 1212], [400, 1180], [460, 1150], [505, 1118],
    [545, 1085], [560, 1050], [535, 1015], [480, 985], [420, 960]],
]
const START_SIGN = [735, 3640]          // beside the torii: kanji learned
const END_SIGN = [640, 905]             // at the temple stairs: kanji ahead

// A smooth curve through each run (Catmull-Rom), as dense points with their distance along the visible road
const ROAD = (() => {
  const pts = []
  let len = 0
  for (const P of RUNS) {
    let last = null
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)]
      for (let n = 0; n < 10; n++) {
        const t = n / 10, t2 = t * t, t3 = t2 * t
        const f = k => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
          + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t3)
        const p = [f(0), f(1)]
        if (last) len += Math.hypot(p[0] - last[0], p[1] - last[1])
        pts.push([p[0], p[1], len]); last = p
      }
    }
    const end = P[P.length - 1]
    len += Math.hypot(end[0] - last[0], end[1] - last[1])
    pts.push([end[0], end[1], len])
  }
  return pts
})()

// the point a share t (0..1) along the visible road, as [x %, y %] of the picture
function along(t) {
  const want = t * ROAD[ROAD.length - 1][2]
  let j = 0
  while (j < ROAD.length - 2 && ROAD[j + 1][2] < want) j++
  const a = ROAD[j], b = ROAD[j + 1], f = b[2] > a[2] ? (want - a[2]) / (b[2] - a[2]) : 0
  return [(100 * (a[0] + (b[0] - a[0]) * f)) / IW, (100 * (a[1] + (b[1] - a[1]) * f)) / IH]
}
const pct = ([x, y]) => [(100 * x) / IW, (100 * y) / IH]

const LEVEL = { 5: 'N5', 4: 'N4', 3: 'N3', 2: 'N2', 1: 'N1', 0: 'Other' }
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

const haptic = () => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light') } catch { /* outside Telegram */ } }

// a red paper lantern (chōchin): lit for this lesson, dark for the next
function Lantern() {
  return (
    <svg viewBox="0 0 32 46" aria-hidden="true">
      <rect className="tl-cap" x="14" y="0" width="4" height="4" />
      <rect className="tl-cap" x="8" y="3" width="16" height="5" rx="1.5" />
      <ellipse className="tl-paper" cx="16" cy="21" rx="12.5" ry="14" />
      <path className="tl-rib" d="M5 15h22M3.6 21h24.8M5 27h22" />
      <rect className="tl-cap" x="8" y="34" width="16" height="5" rx="1.5" />
      <path className="tl-tassel" d="M16 39v6" />
    </svg>
  )
}

export default function TownMap({ o, s, onOpen, go, onPractice, onAll, tools }) {
  const { num } = useT()
  const [tray, setTray] = useState(false)
  const chars = useMemo(() => [...o.order], [o.order])
  const signAt = useMemo(() => new Map(levelStarts(o.lv)), [o.lv])
  const here = o.states.indexOf('0')                  // the first kanji not learned yet (-1: all learned)
  const lesson = Math.floor(o.learned / LESSON) + 1   // this lesson's number

  // the stretch of road on show: [kind, kanji index or lesson number, class]
  const items = useMemo(() => {
    const out = [], fresh = [], learned = []
    for (let k = 0; k < chars.length; k++) {
      if (o.states[k] === '0') { if (fresh.length < 2 * LESSON) fresh.push(k) } else if (here < 0 || k < here) learned.push(k)
    }
    for (const k of learned.slice(here < 0 ? -12 : -PAST)) out.push(['stone', k, o.states[k] === '1' ? 'is-done' : 'is-done is-star'])
    fresh.forEach((k, j) => {
      if (j % LESSON === 0) out.push(['lantern', lesson + j / LESSON, j === 0 ? 'is-lit' : ''])
      if (j === 0) out.push(['cat'])
      out.push(['stone', k, j === 0 ? 'is-here' : j < LESSON ? 'is-next' : 'is-locked'])
    })
    return out
  }, [chars, o.states, here, lesson])
  const step = 0.96 / (Math.max(items.length, 12) - 1)
  const spots = items.map((it, i) => [it, along(0.02 + i * step)])
  const hereAt = (spots.find(([it]) => it[2] === 'is-here') || spots[spots.length - 1] || [null, [50, 50]])[1]
  const catIdx = spots.findIndex(([it]) => it[0] === 'cat')
  // the cat walks up from the spot before its own (seen from behind), then sits and faces us
  const [sat, setSat] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

  // the box fills the screen from its top down to the tab bar
  const box = useRef(null)
  const scroller = useRef(null)
  const [h, setH] = useState(520)
  useLayoutEffect(() => {
    const fit = () => {
      if (!box.current) return
      const top = box.current.getBoundingClientRect().top + window.scrollY
      const bar = document.querySelector('.tabbar')
      const reserve = bar ? window.innerHeight - bar.getBoundingClientRect().top + 8 : 16
      setH(Math.max(380, Math.round(window.innerHeight - top - reserve)))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // open with the gold stone in the middle (again when fresh data moves it, until the reader scrolls)
  const touched = useRef(false)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || touched.current) return
    el.scrollTop = ((el.clientWidth * IH) / IW) * (hereAt[1] / 100) - el.clientHeight / 2
  }, [hereAt[1], h])

  const blocked = o.lesson_blocked
  let cta = null
  if (here >= 0) {
    if (blocked === 'backlog' || (blocked && o.due)) cta = { label: s.startReview, act: () => go({ name: 'review' }) }
    else if (blocked) cta = { label: s.townTomorrow, act: onPractice, quiet: true }
    else cta = { label: s.townContinue, ch: chars[here], act: () => { haptic(); go({ name: 'lesson' }) } }
  }
  const ahead = Math.max(0, chars.length - o.learned - 2 * LESSON)

  const stone = ([, k, cls], [x, y]) => {
    const ch = chars[k], st = o.states[k], lv = signAt.get(k)
    const side = x > 50 ? 'is-left' : 'is-right'
    return (
      <div key={`k${k}`} className={`kt-spot ${cls === 'is-here' ? 'is-top' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
        {lv && <span className={`kt-lv ${side}`} style={{ '--lv': `var(--${lv === 'Other' ? 'MY' : lv})` }}>{lv === 'Other' ? '+' : lv}</span>}
        <button className={`kt-stone ${cls}`} lang="ja" onClick={() => { haptic(); onOpen(ch) }}
          aria-label={`${ch}: ${s.states[['new', 'learning', 'mastered', 'locked'][+st]]}`}>
          <span className="jp">{ch}</span>
          {st !== '0' && <i className="kt-badge" aria-hidden="true">{st === '1' ? '✓' : '★'}</i>}
          {cls === 'is-locked' && <i className="kt-badge is-lock" aria-hidden="true"><Icon name="lock" size={9} /></i>}
        </button>
      </div>
    )
  }

  const lantern = ([, n, cls], [x, y]) => {
    const now = cls === 'is-lit' && cta && !cta.quiet
    const Tag = now ? 'button' : 'div'
    return (
      <div key={`L${n}`} className="kt-spot" style={{ left: `${x}%`, top: `${y}%` }}>
        <Tag className={`kt-lantern ${cls}`} {...(now ? { onClick: cta.act } : {})}>
          <Lantern />
          <span className="kt-lesson">{s.townLesson(num(n))}</span>
        </Tag>
      </div>
    )
  }

  const board = (at, text, key) => {
    const [x, y] = pct(at)
    return (
      <div key={key} className="kt-spot" style={{ left: `${x}%`, top: `${y}%` }}>
        <button className="kt-board" onClick={() => { haptic(); onAll() }}><span dir="auto">{text}</span></button>
      </div>
    )
  }

  return (
    <section className="kt" ref={box} style={{ height: h }}>
      <div className="kt-scroll" ref={scroller} onTouchStart={() => { touched.current = true }} onWheel={() => { touched.current = true }}>
        <div className="kt-pic" dir="ltr">
          {TILES.map(([src, th]) => <img key={src} src={src} width={IW} height={th} alt="" decoding="async" />)}
          {o.learned > 0 && board(START_SIGN, s.townLearned(num(o.learned)), 'start')}
          {spots.map(([it, at]) => (it[0] === 'stone' ? stone(it, at) : it[0] === 'lantern' ? lantern(it, at) : null))}
          {catIdx >= 0 && (() => {
            const [x1, y1] = spots[catIdx][1], [x0, y0] = catIdx > 0 ? spots[catIdx - 1][1] : [x1, y1 + 3]
            return (
              <div className={`kt-cat ${sat ? 'is-sat' : ''}`} onAnimationEnd={e => e.target === e.currentTarget && setSat(true)}
                style={{ '--x0': `${x0}%`, '--y0': `${y0}%`, left: `${x1}%`, top: `${y1}%` }}>
                <CatSprite name={sat ? 'sit' : 'walkaway'} size={60} />
              </div>
            )
          })()}
          {board(END_SIGN, here < 0 ? s.townAllDone : s.townAhead(num(ahead)), 'end')}
        </div>
      </div>

      <header className="kt-bar">
        <div className="kt-bar-main">
          <b>{s.title}</b>
          {here >= 0 && <span className="kt-chip">{s.townLesson(num(lesson))}</span>}
        </div>
        {o.due > 0 && <button className="kt-review" onClick={() => { haptic(); go({ name: 'review' }) }}>{s.townReview(num(o.due))}</button>}
        <button className={`kt-more ${tray ? 'is-on' : ''}`} onClick={() => setTray(v => !v)} aria-expanded={tray} aria-label={s.townMore}>
          <Icon name="search" size={18} />
        </button>
        <div className="kt-progress">
          <span aria-hidden="true"><i style={{ width: `${(100 * o.learned) / Math.max(1, chars.length)}%` }} /></span>
          <small>{num(o.learned)} / {num(chars.length)}</small>
        </div>
        {tray && <div className="kt-tray">{tools}</div>}
      </header>

      {cta && (
        <button className={`btn kt-go ${cta.quiet ? 'is-quiet' : ''}`} onClick={cta.act}>
          <span>{cta.label}{cta.ch && <span className="jp" lang="ja"> {cta.ch}</span>}</span>
          <Icon name="chev" size={20} className="kt-go-chev" />
        </button>
      )}
    </section>
  )
}
