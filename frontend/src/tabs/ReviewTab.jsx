import { useState, useEffect, useCallback, useRef } from 'react'
import { api } from '../api'
import { Example, LevelTag, wordSize, useMe } from '../levels'
import { useT, meaningOf, exampleOf } from '../i18n'
import { useFocus } from '../hooks/useTelegram'
import { Art } from '../art'
import Trail from '../Trail'
import WordVoice, { stopVoice } from '../WordVoice'

// Again / Hard / Good / Easy. `nextDays` mirrors the server's schedule so each
// button can say roughly when the word comes back.
const GRADES = [{ g: 0, cls: 'again' }, { g: 1, cls: 'hard' }, { g: 2, cls: 'good' }, { g: 3, cls: 'easy' }]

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
  const { t, lang, serverMsg } = useT()

  // Grades are saved in the background so the next card shows at once.
  // `saving` holds the request still running for each word; grades for the
  // same word go one after another so the server sees them in order.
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

  function reveal() {
    if (shown || !w) return
    if (w.example_jp) api.event('example')            // Curious Cat: example sentences read
    setTurning(true)
    setShown(true)
    setTimeout(() => setTurning(false), 340)
  }

  function grade(g) {
    if (!item || !shown) return
    stopVoice()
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
      if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal() }
      else if (shown && ['1', '2', '3', '4'].includes(e.key)) grade(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Running low: fetch the next batch while the last few cards are still showing
  useEffect(() => {
    if (session.done > 0 && queue.length <= 5) fetchMore()
  }, [queue.length])

  if ((loading || fetching.current) && !w) return <div className="empty"><Art id="loading" size={130} />{t('loadingCards')}</div>
  if (error) return (
    <div className="screen">
      <div className="empty"><Art id="offline" size={140} />{t('cardsFailed', error)}</div>
      <button className="btn-plain" onClick={() => fetchMore(true)}>{t('retry')}</button>
    </div>
  )

  if (!w) return (
    <div className="screen">
      <div className="empty">
        <Art id={session.done ? 'done' : 'home_night'} size={150} />
        <span className="jp">お疲れさまでした</span>
        {session.done ? t('allDone', session.done, session.again) : t('nothingDue')}
        <br />{t('moreToday')}
      </div>
      {onQuiz && <button className="btn" onClick={onQuiz}>{t('stepQuizNext')}</button>}
      <button className={onQuiz ? 'btn-plain' : 'btn'} onClick={onDone}>{t('backHome')}</button>
    </div>
  )

  const total = session.done + queue.length
  const pct = total ? (session.done / total) * 100 : 0
  return (
    <div className="screen">
      <Trail pct={pct} mood={shown ? 'hello' : 'unsure'} />
      <div className="counter">
        <span>{item.is_new ? t('newWord') : t('reviewL')}</span>
        <span>{t('left', queue.length)}</span>
      </div>

      {heartToast > 0 && <div className="heart-toast" role="status">+1 ❤️ {t('heartEarned')}</div>}
      <div className={`tango ${turning ? 'turn' : ''}`} onClick={reveal}
        role={shown ? undefined : 'button'} aria-label={shown ? undefined : t('showAnswerBtn')}
        style={{ cursor: shown ? 'default' : 'pointer' }}>
        <div className="tango-meta"><LevelTag level={w.level} />{shown && <WordVoice word={w} label={t('listen')} />}</div>
        <div className="tango-word" style={{ fontSize: wordSize(w.kanji) }}>{w.kanji}</div>

        {shown ? (
          <>
            {w.reading && <div className="tango-reading">{w.reading}{roma && w.romaji && <span className="roma">{w.romaji}</span>}</div>}
            {!w.reading && roma && w.romaji && <span className="roma" style={{ textAlign: 'center' }}>{w.romaji}</span>}
            <div className="tango-meaning">{meaningOf(w, lang)}</div>
            {w.hint && lang === 'en' && <div className="tango-hint">{w.hint}</div>}
            {w.example_jp && (
              <>
                <hr className="tango-rule" />
                <p className="example-jp ex-line" dir="ltr"><Example text={w.example_jp} target={w.example_target} />
                  <WordVoice word={w} part="sentence" label={t('listenSentence')} />
                  {roma && w.example_romaji && <span className="roma">{w.example_romaji}</span>}</p>
                <p className="example-en" dir="auto">{exampleOf(w, lang)}</p>
              </>
            )}
          </>
        ) : (
          <p className="tango-prompt">{t('sayIt')}</p>
        )}
      </div>

      {shown ? (
        <div className="grades">
          {GRADES.map(b => (
            <button key={b.g} className={`grade ${b.cls}`} onClick={() => grade(b.g)}>
              {t('grades')[b.g]}<small>{nextDays(item.interval, b.g, t)}</small>
            </button>
          ))}
        </div>
      ) : (
        <button className="btn" onClick={reveal}>{t('showAnswerBtn')}</button>
      )}
    </div>
  )
}
