import { useState, useEffect, useCallback, useRef } from 'react'
import { api } from '../api'
import { useMe } from '../levels'
import { useT } from '../i18n'
import { useFocus, isCovered } from '../hooks/useTelegram'
import Trail from '../Trail'
import { stopAllSounds } from '../sounds'
import { FACES, KanjiCard, canShow, useRS } from '../review/faces'
import { m, AnimatePresence, useMotionValue, useTransform } from 'motion/react'
import Press, { SPRING } from '../motion/Press'
import CatSprite, { preloadSprites } from '../CatSprite'
import Loading from '../Loading'
import { inkCard, warmInk } from '../fx/spark'

// The one review deck: today's share of the words, IT words, kanji and grammar due, then today's new words
// (backend/deck.py). Every card has an id and a kind; the kind picks its face (review/faces.jsx).

// Again / Hard / Good / Easy. A card's `next` holds the days each would make it wait (userdb.waits), so each
// button can say when the word comes back.
const GRADES = [{ g: 0, cls: 'again' }, { g: 1, cls: 'hard' }, { g: 2, cls: 'good' }, { g: 3, cls: 'easy' }]

// Swipe a shown card: right is Good, left is Again (the buttons still do all four)
const SWIPE = 100
const MORE = 20                                  // cards in one extra round, after today's share
// where a graded card flies off to: Again left, Good and Easy right, Hard drops away
const FLY = {
  0: { x: -420, rotate: -16 }, 1: { y: 90, scale: 0.9 }, 2: { x: 420, rotate: 16 }, 3: { x: 420, y: -60, rotate: 20 },
}
const card = {
  enter: { opacity: 0, scale: 0.94, y: 14 },
  center: { opacity: 1, scale: 1, y: 0, transition: SPRING },
  exit: g => (g === 'ink' ? { opacity: 0, transition: { duration: 0 } } : { ...(FLY[g] || FLY[2]), opacity: 0, transition: { duration: 0.3, ease: [0.4, 0, 0.9, 0.6] } }),
}
const grades = { hidden: {}, shown: { transition: { staggerChildren: 0.035 } } }
const gradeIn = { hidden: { opacity: 0, y: 10 }, shown: { opacity: 1, y: 0, transition: SPRING } }

function SwipeCard({ canSwipe, onSwipe, labels, children }) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-240, 240], [-10, 10])
  const good = useTransform(x, [24, SWIPE], [0, 1])
  const again = useTransform(x, [-SWIPE, -24], [1, 0])
  function end(_, { offset, velocity }) {
    if (offset.x > SWIPE || (offset.x > 40 && velocity.x > 650)) onSwipe(2)
    else if (offset.x < -SWIPE || (offset.x < -40 && velocity.x < -650)) onSwipe(0)
  }
  return (
    <m.div className="swipe" style={{ x, rotate }} variants={card} initial="enter" animate="center" exit="exit"
      drag={canSwipe ? 'x' : false} dragSnapToOrigin dragElastic={0.85} onDragEnd={end}>
      {children}
      <m.span className="swipe-tag is-good" style={{ opacity: good }} aria-hidden="true">{labels[2]}</m.span>
      <m.span className="swipe-tag is-again" style={{ opacity: again }} aria-hidden="true">{labels[0]}</m.span>
    </m.div>
  )
}

function nextDays(d, t) {
  if (d == null) return '\u00a0'                  // just missed: the server's answer brings the new days
  if (d === 0) return t('nextToday')
  return d === 1 ? t('nextTomorrow') : d < 30 ? t('nextDays', d) : d < 365 ? t('nextMonths', Math.round(d / 30)) : t('nextYears', Math.round(d / 365))
}

// kinds: what the button that opened it promised ('kana' while the learner is still on the alphabet, 'kanji' from the
// Kanji page, 'word,it' from Words and the words course in Learn); none: the whole deck
export default function ReviewTab({ onDone, onQuiz, kinds = null, doneLabel = null }) {
  const [queue,   setQueue]   = useState([])
  const [shown,   setShown]   = useState(false)
  const [turning, setTurning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const [session, setSession] = useState({ done: 0, again: 0 })
  const [taught, setTaught] = useState(0)          // new words shown this visit (each also comes back as a check)
  const [behind, setBehind] = useState(0)          // cards of today's share the server hasn't sent yet
  const [later, setLater] = useState(0)            // cards due that wait for the next days
  const { t, num, serverMsg, ratio } = useT()
  const rs = useRS()

  // Grades are saved in the background so the next card shows at once.
  // `saving` holds the request still running for each card; grades for the
  // same card go one after another so the server sees them in order.
  const lastGrade = useRef(2)                     // which way the card that just left flies
  const [swiped, setSwiped] = useState(() => { try { return !!localStorage.getItem('swiped') } catch { return true } })
  const saving   = useRef(new Map())
  const graded   = useRef(new Set())   // every card graded this visit; "Again" cards come back locally
  const fetching = useRef(false)
  const extra    = useRef(false)      // going on after today's share: one batch at a time, only when asked
  const queueNow = useRef(queue)
  queueNow.current = queue

  // Ask the server for due cards and add the ones we don't already hold.
  // Cards already graded this visit are skipped, so a card whose grade is
  // still saving (or just saved) never comes back twice.
  const fetchMore = useCallback(async (first = false, more = false) => {
    if (fetching.current) return
    fetching.current = true
    extra.current = more
    if (first || queueNow.current.length === 0) { setLoading(true); setError(null) }
    try {
      const d = await api.deck(more ? MORE : 30, kinds, more)
      setLater(d.later || 0)
      setBehind(more ? 0 : Math.max(0, d.due + d.new - d.items.length))
      setQueue(q => {
        const have = new Set([...q.map(x => x.id), ...graded.current])
        return [...q, ...d.items.filter(x => !have.has(x.id) && canShow(x))]
      })
    } catch (e) {
      if (queueNow.current.length === 0) setError(serverMsg(e.message))
    } finally { fetching.current = false; setLoading(false) }
  }, [])

  useEffect(() => { fetchMore(true); warmInk() }, [fetchMore])

  const item = queue[0]
  const w = item?.word                            // words and IT words only
  const face = FACES[item?.kind]
  useFocus(!!item)
  const { me, reload } = useMe()
  const [heartToast, setHeartToast] = useState(0)
  useEffect(() => {
    if (!heartToast) return
    const id = setTimeout(() => setHeartToast(0), 2200)
    return () => clearTimeout(id)
  }, [heartToast])
  const roma = !!me?.user?.romaji && w?.level === 'N5'          // rōmaji for N5 words, if turned on
  // A word never seen before is taught first (answer side up), then asked a few cards later:
  // nobody should be tested on a word the app hasn't shown them yet.
  const teach = !!item?.is_new && !item?.taught
  const open = shown || teach

  function learn() {
    if (!teach) return
    stopAllSounds()
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light')
    lastGrade.current = 1
    setTaught(n => n + 1)
    setQueue(q => {
      const rest = q.slice(1)
      rest.splice(Math.min(rest.length, 3), 0, { ...item, taught: true })
      return rest
    })
  }

  function reveal() {
    if (shown || !face) return
    if (w?.example_jp) api.event('example')            // Curious Cat: example sentences read
    setTurning(true)
    setShown(true)
    setTimeout(() => setTurning(false), 340)
  }

  function grade(g, bySwipe = false) {
    if (!item || !shown) return
    stopAllSounds()
    // a swiped card flies on; after a button it dissolves into ink, on phones that can (fx/ink.js)
    lastGrade.current = !bySwipe && inkCard(document.querySelector('.deck .tango'), g) ? 'ink' : g
    if (bySwipe && !swiped) { setSwiped(true); try { localStorage.setItem('swiped', '1') } catch { /* storage off */ } }
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(g === 0 ? 'medium' : 'light')
    // move on now
    setSession(s => ({ done: s.done + 1, again: s.again + (g === 0 ? 1 : 0) }))
    setShown(false)
    setQueue(q => {
      const rest = q.slice(1)
      // "Again": see it once more a few cards later
      if (g === 0) rest.splice(Math.min(rest.length, 4), 0, { ...item, is_new: false, missed: false, next: null })
      return rest
    })
    // save in the background; if it fails, say so and put the card back
    const id = item.id
    graded.current.add(id)
    const p = (saving.current.get(id) || Promise.resolve()).then(() => api.grade(id, g)).then(r => {
      if (r?.next) setQueue(q => q.map(x => (x.id === id ? { ...x, next: r.next } : x)))    // missed, so it is still here
      if (r?.heart_earned) { setHeartToast(n => n + 1); reload?.() }        // practice earned a heart back
    }).catch(e => {
      alert(serverMsg(e.message))
      setSession(s => ({ done: s.done - 1, again: s.again - (g === 0 ? 1 : 0) }))
      setShown(false)                                    // the card in front may be open: this one starts closed
      setQueue(q => [item, ...q.filter(x => x.id !== id)])
    }).finally(() => { if (saving.current.get(id) === p) saving.current.delete(id) })
    saving.current.set(id, p)
  }

  // A kanji's checks: saved before moving on, because a miss brings fresh questions for the second try
  async function gradeChecks(it, results) {
    try {
      const r = await api.grade(it.id, null, results)
      graded.current.add(it.id)
      if (r.heart_earned) { setHeartToast(n => n + 1); reload?.() }
      return r
    } catch (e) { alert(serverMsg(e.message)); throw e }
  }
  function afterChecks(it, r) {
    stopAllSounds()
    lastGrade.current = r.again ? 0 : 2
    setSession(s => ({ done: s.done + 1, again: s.again + (r.again ? 1 : 0) }))
    setQueue(q => {
      const rest = q.slice(1)
      if (r.item) rest.splice(Math.min(rest.length, 4), 0, r.item)
      return rest
    })
    window.scrollTo(0, 0)
  }

  // Keyboard: space shows the answer, 1–4 grade (handy in Telegram Desktop)
  useEffect(() => {
    function onKey(e) {
      if (!face || e.repeat || isCovered()) return      // a word page over the card: the keys are its own
      if (teach && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); learn() }
      else if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal() }
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) grade(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Running low: fetch the next batch while the last few cards are still showing
  useEffect(() => {
    if (session.done > 0 && queue.length <= 5 && !extra.current) fetchMore()
    if (queue.length <= 2) preloadSprites('dance')           // the "all done" cat, ready in time
  }, [queue.length])

  if ((loading || fetching.current) && !item) return <Loading className="empty" size={130} text={t('loadingCards')} />
  if (error) return (
    <div className="screen">
      <div className="empty"><CatSprite name="cable" size={140} />{t('cardsFailed', error)}</div>
      <button className="btn-plain" onClick={() => fetchMore(true, extra.current)}>{t('retry')}</button>
    </div>
  )

  if (!item) return (
    <div className="screen">
      <div className="empty">
        <CatSprite name={session.done ? 'dance' : 'lazy'} size={150} />
        <span className="jp">お疲れさまでした</span>
        {session.done || later > 0 ? rs.kindDone[kinds] || (session.done ? t('allDone', session.done, session.again || '') : rs.dayDone) : t('nothingDue')}
        <br />{later > 0 ? rs.later(later, num(later)) : kinds === 'kana' ? rs.lettersDone : kinds === 'kanji' ? null : t('moreToday')}
      </div>
      {onQuiz && <Press className="btn" onClick={onQuiz}>{t('stepQuizNext')}</Press>}
      <Press className={onQuiz ? 'btn-plain' : 'btn'} onClick={onDone}>{doneLabel || t('backHome')}</Press>
      {later > 0 && <button className="btn-text" style={{ display: 'block', margin: '10px auto 0' }} onClick={() => fetchMore(true, true)}>{rs.goOn(num(Math.min(MORE, later)))}</button>}
    </div>
  )

  const total = session.done + taught + queue.length + behind      // the number on the button that opened it
  const pct = total ? ((session.done + taught) / total) * 100 : 0
  return (
    <div className="screen">
      <Trail pct={pct} mood={shown ? 'hello' : 'unsure'} />
      <div className="counter">
        <span>{teach ? t('newWord') : item.taught ? t('quickCheck') : rs.kind[item.kind] || t('reviewL')}</span>
        <span className="fc-count">{ratio(session.done + taught + 1, total)}</span>
      </div>

      {heartToast > 0 && <div key={heartToast} className="heart-toast" role="status"><bdi dir="ltr">+{num(1)}</bdi> <span className="toast-heart">❤️</span> {t('heartEarned')}</div>}
      {/* a mistake from last time (a quiz or a review), back to be put right */}
      {item.missed && !teach && <p className="rv-missed">{rs.missed}</p>}
      {item.kind === 'kanji' ? (
        <KanjiCard key={`${item.id}-${session.done}`} item={item} onGrade={r => gradeChecks(item, r)} onNext={r => afterChecks(item, r)} />
      ) : <>
      <div className="deck">
      <AnimatePresence initial={false} custom={lastGrade.current}>
      <SwipeCard key={`${item.id}-${session.done}-${item.taught ? 't' : ''}`} canSwipe={shown} onSwipe={g => grade(g, true)} labels={t('grades')}>
      <div className={`tango ${turning ? 'turn' : ''}`} onClick={reveal}
        role={open ? undefined : 'button'} aria-label={open ? undefined : t('showAnswerBtn')}
        style={{ cursor: open ? 'default' : 'pointer' }}>
        <face.Front item={item} open={open} />
        {open ? <face.Back item={item} roma={roma} /> : <p className="tango-prompt">{face.prompt ? face.prompt(rs) : t('sayIt')}</p>}
      </div>
      </SwipeCard>
      </AnimatePresence>
      </div>

      {teach ? (
        <div className="rv-bar">
          <Press className="btn" onClick={learn}>{t('gotIt')}</Press>
          {taught === 0 && <p className="note swipe-hint">{t('teachNote')}</p>}   {/* how it works: once, on the first new word */}
        </div>
      ) : shown ? (
        <div className="rv-bar">
        <m.div className="grades" variants={grades} initial="hidden" animate="shown">
          {GRADES.map(b => (
            <m.button key={b.g} className={`grade ${b.cls}`} onClick={() => grade(b.g)}
              variants={gradeIn} whileTap={{ scale: 0.94, y: 3 }}>
              {t('grades')[b.g]}<small>{nextDays(item.next?.[b.g], t)}</small>
            </m.button>
          ))}
        </m.div>
        {!swiped && <p className="note swipe-hint">{t('swipeHint')}</p>}
        </div>
      ) : (
        <div className="rv-bar"><Press className="btn" onClick={reveal}>{t('showAnswerBtn')}</Press></div>
      )}
      </>}
    </div>
  )
}
