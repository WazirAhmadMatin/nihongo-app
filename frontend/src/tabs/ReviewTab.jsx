import { useState, useEffect, useCallback, useRef } from 'react'
import { api } from '../api'
import { Example, LevelTag, wordSize, useMe } from '../levels'
import { useT, meaningOf, exampleOf } from '../i18n'
import { useFocus } from '../hooks/useTelegram'
import Trail from '../Trail'
import WordVoice, { stopVoice } from '../WordVoice'
import AnimeButton from '../AnimeLines'
import { wordLink } from '../lookup'
import Icon from '../Icon'
import { m, AnimatePresence, useMotionValue, useTransform } from 'motion/react'
import Press, { SPRING } from '../motion/Press'
import CatSprite, { preloadSprites } from '../CatSprite'
import Loading from '../Loading'

// Again / Hard / Good / Easy. `nextDays` mirrors the server's schedule so each
// button can say roughly when the word comes back.
const GRADES = [{ g: 0, cls: 'again' }, { g: 1, cls: 'hard' }, { g: 2, cls: 'good' }, { g: 3, cls: 'easy' }]

// Swipe a shown card: right is Good, left is Again (the buttons still do all four)
const SWIPE = 100
// where a graded card flies off to: Again left, Good and Easy right, Hard drops away
const FLY = {
  0: { x: -420, rotate: -16 }, 1: { y: 90, scale: 0.9 }, 2: { x: 420, rotate: 16 }, 3: { x: 420, y: -60, rotate: 20 },
}
const card = {
  enter: { opacity: 0, scale: 0.94, y: 14 },
  center: { opacity: 1, scale: 1, y: 0, transition: SPRING },
  exit: g => ({ ...(FLY[g] || FLY[2]), opacity: 0, transition: { duration: 0.3, ease: [0.4, 0, 0.9, 0.6] } }),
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

function nextDays(interval, g, t) {
  const ivl = interval || 0
  if (g === 0) return t('nextToday')
  let d
  if (ivl < 1) d = g === 3 ? 4 : 1
  else if (g === 1) d = Math.max(ivl * 1.2, ivl + 1)
  else if (g === 2) d = Math.max(ivl * 2.5, ivl + 1)
  else d = Math.max(ivl * 3.25, ivl + 2)
  d = Math.round(d)
  return d === 1 ? t('nextTomorrow') : d < 30 ? t('nextDays', d) : d < 365 ? t('nextMonths', Math.round(d / 30)) : t('nextYears', Math.round(d / 365))
}

export default function ReviewTab({ onDone, onQuiz }) {
  const [queue,   setQueue]   = useState([])
  const [shown,   setShown]   = useState(false)
  const [turning, setTurning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const [session, setSession] = useState({ done: 0, again: 0 })
  const [taught, setTaught] = useState(0)          // new words shown this visit (each also comes back as a check)
  const { t, lang, serverMsg, num } = useT()

  // Grades are saved in the background so the next card shows at once.
  // `saving` holds the request still running for each word; grades for the
  // same word go one after another so the server sees them in order.
  const lastGrade = useRef(2)                     // which way the card that just left flies
  const [swiped, setSwiped] = useState(() => { try { return !!localStorage.getItem('swiped') } catch { return true } })
  const saving   = useRef(new Map())
  const graded   = useRef(new Set())   // every word graded this visit; "Again" cards come back locally
  const fetching = useRef(false)
  const queueNow = useRef(queue)
  queueNow.current = queue

  // Ask the server for due cards and add the ones we don't already hold.
  // Words already graded this visit are skipped, so a card whose grade is
  // still saving (or just saved) never comes back twice.
  const fetchMore = useCallback(async (first = false) => {
    if (fetching.current) return
    fetching.current = true
    if (first || queueNow.current.length === 0) { setLoading(true); setError(null) }
    try {
      const d = await api.reviewQueue(30)
      setQueue(q => {
        const have = new Set([...q.map(x => x.word.id), ...graded.current])
        return [...q, ...d.items.filter(x => !have.has(x.word.id))]
      })
    } catch (e) {
      if (queueNow.current.length === 0) setError(serverMsg(e.message))
    } finally { fetching.current = false; setLoading(false) }
  }, [])

  useEffect(() => { fetchMore(true) }, [fetchMore])

  const item = queue[0]
  const w = item?.word
  useFocus(!!w)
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
    stopVoice()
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
    if (shown || !w) return
    if (w.example_jp) api.event('example')            // Curious Cat: example sentences read
    setTurning(true)
    setShown(true)
    setTimeout(() => setTurning(false), 340)
  }

  function grade(g, bySwipe = false) {
    if (!item || !shown) return
    stopVoice()
    lastGrade.current = g
    if (bySwipe && !swiped) { setSwiped(true); try { localStorage.setItem('swiped', '1') } catch { /* storage off */ } }
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(g === 0 ? 'medium' : 'light')
    // move on now
    setSession(s => ({ done: s.done + 1, again: s.again + (g === 0 ? 1 : 0) }))
    setShown(false)
    setQueue(q => {
      const rest = q.slice(1)
      // "Again": see it once more a few cards later
      if (g === 0) rest.splice(Math.min(rest.length, 4), 0, { ...item, is_new: false, interval: 0 })
      return rest
    })
    // save in the background; if it fails, say so and put the card back
    const id = w.id
    graded.current.add(id)
    const p = (saving.current.get(id) || Promise.resolve()).then(() => api.grade(id, g)).then(r => {
      if (r?.heart_earned) { setHeartToast(n => n + 1); reload?.() }        // practice earned a heart back
    }).catch(e => {
      alert(serverMsg(e.message))
      setSession(s => ({ done: s.done - 1, again: s.again - (g === 0 ? 1 : 0) }))
      setQueue(q => [item, ...q.filter(x => x.word.id !== id)])
    }).finally(() => { if (saving.current.get(id) === p) saving.current.delete(id) })
    saving.current.set(id, p)
  }

  // Keyboard: space shows the answer, 1–4 grade (handy in Telegram Desktop)
  useEffect(() => {
    function onKey(e) {
      if (!w) return
      if (teach && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); learn() }
      else if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal() }
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) grade(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Running low: fetch the next batch while the last few cards are still showing
  useEffect(() => {
    if (session.done > 0 && queue.length <= 5) fetchMore()
    if (queue.length <= 2) preloadSprites('dance')           // the "all done" cat, ready in time
  }, [queue.length])

  if ((loading || fetching.current) && !w) return <Loading className="empty" size={130} text={t('loadingCards')} />
  if (error) return (
    <div className="screen">
      <div className="empty"><CatSprite name="cable" size={140} />{t('cardsFailed', error)}</div>
      <button className="btn-plain" onClick={() => fetchMore(true)}>{t('retry')}</button>
    </div>
  )

  if (!w) return (
    <div className="screen">
      <div className="empty">
        <CatSprite name={session.done ? 'dance' : 'lazy'} size={150} />
        <span className="jp">お疲れさまでした</span>
        {session.done ? t('allDone', session.done, session.again) : t('nothingDue')}
        <br />{t('moreToday')}
      </div>
      {onQuiz && <Press className="btn" onClick={onQuiz}>{t('stepQuizNext')}</Press>}
      <Press className={onQuiz ? 'btn-plain' : 'btn'} onClick={onDone}>{t('backHome')}</Press>
    </div>
  )

  const total = session.done + taught + queue.length
  const pct = total ? ((session.done + taught) / total) * 100 : 0
  return (
    <div className="screen">
      <Trail pct={pct} mood={shown ? 'hello' : 'unsure'} />
      <div className="counter">
        <span>{teach ? t('newWord') : item.taught ? t('quickCheck') : t('reviewL')}</span>
        <span className="fc-count">{num(session.done + taught + 1)} / {num(total)}</span>
      </div>

      {heartToast > 0 && <div key={heartToast} className="heart-toast" role="status">+1 <span className="toast-heart">❤️</span> {t('heartEarned')}</div>}
      <div className="deck">
      <AnimatePresence initial={false} custom={lastGrade.current}>
      <SwipeCard key={`${w.id}-${session.done}-${item.taught ? 't' : ''}`} canSwipe={shown} onSwipe={g => grade(g, true)} labels={t('grades')}>
      <div className={`tango ${turning ? 'turn' : ''}`} onClick={reveal}
        role={open ? undefined : 'button'} aria-label={open ? undefined : t('showAnswerBtn')}
        style={{ cursor: open ? 'default' : 'pointer' }}>
        <div className="tango-meta"><LevelTag level={w.level} /></div>
        {open && w.reading && <div className="tango-reading is-top jp" lang="ja">{w.reading}</div>}
        <div className="tango-word" style={{ fontSize: wordSize(w.kanji) }}>{w.kanji}</div>

        {open ? (
          <>
            {roma && w.romaji && <span className="roma" style={{ textAlign: 'center' }}>{w.romaji}</span>}
            <div className="tango-meaning">{meaningOf(w, lang)}</div>
            {w.hint && lang === 'en' && <div className="tango-hint">{w.hint}</div>}
            <div className="tango-sounds">
              <WordVoice word={w} label={t('listen')} text={t('wordBtn')} />
              {w.example_jp && <WordVoice word={w} part="sentence" label={t('listenSentence')} text={t('sentenceBtn')} />}
              <AnimeButton word={w} />
              <button type="button" className="word-voice is-pill" aria-label={t('moreLabel')} {...wordLink(w)}>
                <Icon name="book" size={18} /><span>{t('moreBtn')}</span>
              </button>
            </div>
            {w.example_jp && (
              <>
                <p className="example-jp ex-line tango-ex" dir="ltr"><Example text={`「${w.example_jp}」`} target={w.example_target} />
                  {roma && w.example_romaji && <span className="roma">{w.example_romaji}</span>}</p>
                <p className="example-en" dir="auto">{exampleOf(w, lang)}</p>
              </>
            )}
          </>
        ) : (
          <p className="tango-prompt">{t('sayIt')}</p>
        )}
      </div>
      </SwipeCard>
      </AnimatePresence>
      </div>

      {teach ? (
        <>
          <Press className="btn" onClick={learn}>{t('gotIt')}</Press>
          {taught === 0 && <p className="note swipe-hint">{t('teachNote')}</p>}   {/* how it works: once, on the first new word */}
        </>
      ) : shown ? (
        <>
        <m.div className="grades" variants={grades} initial="hidden" animate="shown">
          {GRADES.map(b => (
            <m.button key={b.g} className={`grade ${b.cls}`} onClick={() => grade(b.g)}
              variants={gradeIn} whileTap={{ scale: 0.94, y: 3 }}>
              {t('grades')[b.g]}<small>{nextDays(item.interval, b.g, t)}</small>
            </m.button>
          ))}
        </m.div>
        {!swiped && <p className="note swipe-hint">{t('swipeHint')}</p>}
        </>
      ) : (
        <Press className="btn" onClick={reveal}>{t('showAnswerBtn')}</Press>
      )}
    </div>
  )
}
