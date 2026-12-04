import { useState, useEffect, useCallback } from 'react'
import { api } from '../api'
import { Example, LevelTag, wordSize } from '../levels'
import { useT, meaningOf, exampleOf } from '../i18n'
import { useFocus } from '../hooks/useTelegram'
import { CatFace } from '../quiz/Cat'
import Trail from '../Trail'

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

export default function ReviewTab({ onDone }) {
  const [queue,   setQueue]   = useState([])
  const [shown,   setShown]   = useState(false)
  const [turning, setTurning] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error,   setError]   = useState(null)
  const [session, setSession] = useState({ done: 0, again: 0, total: 0 })
  const [busy,    setBusy]    = useState(false)
  const { t, lang, serverMsg } = useT()

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const d = await api.reviewQueue(30)
      setQueue(d.items)
      setSession(s => ({ ...s, total: s.done + d.items.length }))
    } catch (e) { setError(serverMsg(e.message)) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const item = queue[0]
  const w = item?.word
  useFocus(!!w)

  function reveal() {
    if (shown || !w) return
    setTurning(true)
    setShown(true)
    setTimeout(() => setTurning(false), 340)
  }

  async function grade(g) {
    if (!item || busy) return
    setBusy(true)
    try {
      await api.grade(w.id, g)
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.(g === 0 ? 'medium' : 'light')
      setSession(s => ({ done: s.done + 1, again: s.again + (g === 0 ? 1 : 0), total: s.total + (g === 0 ? 1 : 0) }))
      setShown(false)
      setQueue(q => {
        const rest = q.slice(1)
        // "Again": see it once more a few cards later
        if (g === 0) rest.splice(Math.min(rest.length, 4), 0, { ...item, is_new: false, interval: 0 })
        return rest
      })
    } catch (e) { alert(serverMsg(e.message)) }
    finally { setBusy(false) }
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

  // Ran out: ask the server whether anything else is due
  useEffect(() => {
    if (!loading && queue.length === 0 && session.done > 0) load()
  }, [queue.length])

  if (loading && !w) return <div className="empty">{t('loadingCards')}</div>
  if (error) return (
    <div className="screen">
      <div className="empty">{t('cardsFailed', error)}</div>
      <button className="btn-plain" onClick={load}>{t('retry')}</button>
    </div>
  )

  if (!w) return (
    <div className="screen">
      <div className="empty">
        <CatFace mood={session.done ? 'proud' : 'sleep'} size={130} />
        <span className="jp">お疲れさまでした</span>
        {session.done ? t('allDone', session.done, session.again) : t('nothingDue')}
        <br />{t('moreToday')}
      </div>
      <button className="btn" onClick={onDone}>{t('backHome')}</button>
    </div>
  )

  const pct = session.total ? (session.done / session.total) * 100 : 0
  return (
    <div className="screen">
      <Trail pct={pct} mood={shown ? 'hello' : 'unsure'} />
      <div className="counter">
        <span>{item.is_new ? t('newWord') : t('reviewL')}</span>
        <span>{t('left', queue.length)}</span>
      </div>

      <div className={`tango ${turning ? 'turn' : ''}`} onClick={reveal}
        role={shown ? undefined : 'button'} aria-label={shown ? undefined : t('showAnswerBtn')}
        style={{ cursor: shown ? 'default' : 'pointer' }}>
        <div className="tango-meta"><LevelTag level={w.level} /></div>
        <div className="tango-word" style={{ fontSize: wordSize(w.kanji) }}>{w.kanji}</div>

        {shown ? (
          <>
            {w.reading && <div className="tango-reading">{w.reading}</div>}
            <div className="tango-meaning">{meaningOf(w, lang)}</div>
            {w.hint && lang === 'en' && <div className="tango-hint">{w.hint}</div>}
            {w.example_jp && (
              <>
                <hr className="tango-rule" />
                <p className="example-jp" dir="ltr"><Example text={w.example_jp} target={w.example_target} /></p>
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
            <button key={b.g} className={`grade ${b.cls}`} onClick={() => grade(b.g)} disabled={busy}>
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
