// "See it in anime": short anime lines that use the word, from Nadeshiko (nadeshiko.co).
// The "Focus card" (Matin's pick): one scene at a time in a glowing card. A thumbnail with the show
// and episode, ‹ dots ›, a big line with furigana and the word marked (tap it to hear it again), a
// waveform with play, again and slow in one row, the meaning under a blur until tapped (Gemini's
// plain translation with the word's meaning highlighted; the show's subtitle only if that fails), swipe for the next scene, and a cat peeking over the card. The first scene
// plays by itself when the sheet opens.
// Speed: when the button appears we ask the server for the word's lines from its cache only
// (peek: free, never spends Nadeshiko quota), so cached words open at once with the picture
// loaded; the next scene's picture and audio load while you listen. Only the tap may call Nadeshiko
// (their free key has a monthly quota).
// Pictures and audio play straight from Nadeshiko's servers (Nadeshiko has no video clips).
import { useEffect, useRef, useState } from 'react'
import { music } from './music'
import { createPortal } from 'react-dom'
import { api } from './api'
import CatSprite, { hasSprite } from './CatSprite'
import Icon from './Icon'
import { useT } from './i18n'
import { onStopSounds, stopAllSounds } from './sounds'
import { track } from './track'

const cache = new Map()            // key → answer, for this visit
const peeked = new Map()           // key → 'lines' | 'empty' | 'unknown' (the server cache, looked up before the tap)
// Where a word's lines come from: a vocabulary word (/anime) or an IT word or phrase (/it/anime, owner only)
const fetchLines = (word, peek) => word.src === 'it'
  ? api.itAnime(word.id, peek) : (peek ? api.animePeek(word.id) : api.anime(word.id))
const keyOf = word => `${word.src || 'w'}:${word.id}`
// The plain, literal translation of one line (asked once per scene on the server; kept here too)
const plains = new Map()
const fetchPlain = (word, scene, lang) => word.src === 'it'
  ? api.itAnimePlain(word.id, scene, lang) : api.animePlain(word.id, scene, lang)

// One audio element for the whole app, first played inside the tap that opens the sheet: phones
// only let a page start sound from a tap, and an element unlocked once may play again later, so
// the first scene can start by itself when its lines arrive.
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
let shared = null
function sharedAudio() { return shared || (shared = new Audio()) }
function unlockAudio() {
  const a = sharedAudio()
  if (a.src && a.src !== SILENT) return
  a.src = SILENT
  a.play().catch(() => {})
}

function warm(item) {               // start loading a scene's picture and audio
  if (!item) return
  if (item.image) new Image().src = item.image
  if (item.audio) { const a = new Audio(); a.preload = 'auto'; a.src = item.audio }
}

// Look-ups run two at a time, so a list of words (the IT section) doesn't flood the server
let running = 0
const waiting = []
function queued(job) {
  return new Promise((resolve, reject) => {
    waiting.push(() => job().then(resolve, reject).finally(() => { running--; if (waiting.length) { running++; waiting.shift()() } }))
    if (running < 2) { running++; waiting.shift()() }
  })
}

/** Look the word up in the server's cache before the tap (free). Keeps the answer if it has lines;
 *  resolves to 'empty' when the word was searched lately and has none (its button is then hidden). */
function peek(word) {
  const k = keyOf(word)
  if (cache.has(k)) return Promise.resolve('lines')
  if (peeked.has(k)) return Promise.resolve(peeked.get(k))
  peeked.set(k, 'unknown')
  return queued(() => fetchLines(word, true)).then(d => {
    if (d.items?.length) {
      cache.set(k, d)
      if (d.items[0].image) new Image().src = d.items[0].image
    }
    const got = d.items?.length ? 'lines' : d.why === 'empty' ? 'empty' : 'unknown'
    peeked.set(k, got)
    return got
  }).catch(() => 'unknown')
}
const BARS = 34                    // waveform bars
// the peeking cat: Matin's "listening" sheet once it is in assets/sprites, the reading cat until then
const CAT = hasSprite('listen') ? 'listen' : 'desk'

function openLink(url) {
  const tg = window.Telegram?.WebApp
  if (tg?.initData && tg.openLink) tg.openLink(url)
  else window.open(url, '_blank', 'noopener')
}

// Clicks inside the sheet must not reach the card behind it (a portal still bubbles in React)
const stop = e => e.stopPropagation()

// A waveform drawn from the scene id: the same shape every time (we never download the audio to measure it)
function wave(id) {
  let h = 2166136261
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return Array.from({ length: BARS }, (_, i) => {
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    const env = Math.sin(Math.PI * (i + 0.5) / BARS) ** 0.6           // louder in the middle
    return 0.22 + 0.78 * env * (0.35 + 0.65 * ((h >>> 0) % 1000) / 1000)
  })
}

// The plain translation with the word's meaning marked: Gemini wraps it in ⟦ ⟧; older saved
// translations have no marks, so then the first meaning from the word list that appears is marked.
function marked(text, gloss) {
  const m = /^(.*?)⟦(.+?)⟧(.*)$/s.exec(text)
  if (m) return [m[1], m[2], m[3]]
  const plainText = text.replace(/[⟦⟧]/g, '')
  const low = plainText.toLowerCase()
  const words = (gloss || '').split(/[,;/،؛()]/).map(x => x.replace(/^(to|a|an|the)\s+/i, '').trim()).filter(x => x.length > 1)
  for (const w of words) {
    const i = low.indexOf(w.toLowerCase())
    if (i >= 0) return [plainText.slice(0, i), plainText.slice(i, i + w.length), plainText.slice(i + w.length)]
  }
  return [plainText, '', '']
}

// The line, lit up to `progress` (0–1) like karaoke while it plays. Pieces of the word sit in one box.
function Line({ ja, progress, on }) {
  const total = ja.reduce((n, p) => n + p[0].length, 0) || 1
  const size = total > 22 ? 'is-longer' : total > 12 ? 'is-long' : ''   // long lines get smaller and wrap
  let at = 0
  const groups = []                          // runs of marked / unmarked pieces
  for (const p of ja) {
    const last = groups[groups.length - 1]
    if (last && last.mark === !!p[1]) last.pieces.push(p)
    else groups.push({ mark: !!p[1], pieces: [p] })
  }
  const piece = ([text, , reading], key) => {
    const lit = on && at / total < progress
    at += text.length
    return reading
      ? <ruby key={key} className={lit ? 'is-lit' : ''}>{text}<rt>{reading}</rt></ruby>
      : <span key={key} className={lit ? 'is-lit' : ''}>{text}</span>
  }
  return (
    <p className={`anime-ja jp ${size} ${on ? 'is-on' : ''}`} lang="ja" dir="ltr">
      {groups.map((g, i) => g.mark
        ? <span key={i} className="is-mark">{g.pieces.map((p, j) => piece(p, j))}</span>
        : g.pieces.map((p, j) => piece(p, `${i}-${j}`)))}
    </p>
  )
}

function Sheet({ word, onClose }) {
  const { t, num, lang } = useT()
  const [data, setData] = useState(cache.get(keyOf(word)) || null)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [slow, setSlow] = useState(false)
  const [showEn, setShowEn] = useState(false)
  const [plain, setPlain] = useState({})      // scene id → text, '' while loading, null when it failed
  const [index, setIndex] = useState(0)
  const [noPic, setNoPic] = useState({})
  const audio = useRef(null)
  const touch = useRef(null)
  const auto = useRef(false)

  useEffect(() => {                  // the app's music fades out while the card is open
    music.duck('anime-card', true)
    return () => music.duck('anime-card', false)
  }, [])

  useEffect(() => {                  // the shared audio element, with this sheet's listeners
    const a = audio.current = sharedAudio()
    const on = { ended: () => { setProgress(1); setPlaying(false) }, pause: () => setPlaying(false),
      playing: () => setPlaying(true), error: () => setPlaying(false) }
    for (const k in on) a.addEventListener(k, on[k])
    return () => { for (const k in on) a.removeEventListener(k, on[k]); a.pause() }
  }, [])

  useEffect(() => {
    if (data) return
    let live = true
    fetchLines(word, false).then(d => { if (!live) return; if (d.items?.length) cache.set(keyOf(word), d); setData(d) })
      .catch(() => live && setFailed(true))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id, data])

  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    const off = onStopSounds(() => { audio.current?.pause(); setPlaying(false) })
    return () => { window.removeEventListener('keydown', k); off() }
  }, [onClose])

  // follow the audio smoothly (timeupdate alone moves in quarter-second jumps)
  useEffect(() => {
    if (!playing) return
    let raf
    const tick = () => {
      const a = audio.current
      if (a && a.duration) setProgress(Math.min(1, a.currentTime / a.duration))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing])

  useEffect(() => { if (audio.current) audio.current.playbackRate = slow ? 0.75 : 1 }, [slow])

  const items = data?.items || []
  const it = items[index]

  function player() {
    const a = audio.current = audio.current || sharedAudio()
    if (it && a.dataset.id !== it.id) { a.src = it.audio; a.dataset.id = it.id }
    a.playbackRate = slow ? 0.75 : 1
    return a
  }

  function play(from = null) {
    if (!it?.audio) return
    const a = player()
    if (from == null && playing) { a.pause(); return }
    stopAllSounds()
    if (from != null || a.ended || progress >= 1) a.currentTime = from ?? 0
    a.play().then(() => { a.playbackRate = slow ? 0.75 : 1 }).catch(() => setPlaying(false))
    track(from === 0 ? 'anime_again' : 'anime_play')
  }

  // the first scene plays by itself (if the phone allows it; if not, the play button is there)
  useEffect(() => {
    if (auto.current || !it?.audio) return
    auto.current = true
    play(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it?.id])

  useEffect(() => { warm(items[index + 1]) }, [items, index])   // the next scene is ready to go

  function seek(v) {
    if (!it?.audio) return
    const a = player()
    setProgress(v)
    const go = () => { if (a.duration) a.currentTime = v * a.duration }
    if (a.duration) go(); else { a.addEventListener('loadedmetadata', go, { once: true }); a.load() }
  }

  function go(i) {
    if (i < 0 || i >= items.length || i === index) return
    audio.current?.pause()
    setPlaying(false); setProgress(0); setIndex(i); setShowEn(false)
    track('anime_next')
  }
  const onTouchStart = e => { touch.current = e.touches[0].clientX }
  const onTouchEnd = e => {
    if (touch.current == null) return
    const dx = e.changedTouches[0].clientX - touch.current
    touch.current = null
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1))
  }

  // the plain translation of the scene on screen (saved for good on the server, so each scene is asked once)
  useEffect(() => {
    if (!data?.plain || !it?.id) return
    const k = `${lang}:${it.id}`
    if (plains.has(k)) { setPlain(p => ({ ...p, [k]: plains.get(k) })); return }
    setPlain(p => ({ ...p, [k]: '' }))
    fetchPlain(word, it.id, lang)
      .then(r => r?.text || null).catch(() => null)
      .then(text => { if (text) plains.set(k, text); setPlain(p => ({ ...p, [k]: text })) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it?.id, lang, data?.plain])

  const gloss = data?.gloss ? ((lang === 'fa' && data.gloss.fa) || data.gloss.en) : ''
  const plainText = it ? plain[`${lang}:${it.id}`] : undefined
  // what the meaning box shows: Gemini's translation; Nadeshiko's subtitle if Gemini is off or failed
  const waiting = !!data?.plain && plainText === ''
  const useSub = !data?.plain || plainText === null
  const meaning = waiting ? '' : useSub ? (it?.en || '') : (plainText || '')
  const mLang = useSub ? 'en' : lang
  const mGloss = data?.gloss ? ((mLang === 'fa' && data.gloss.fa) || data.gloss.en) : ''
  const link = data?.link || `https://nadeshiko.co/en/search/${encodeURIComponent(word.kanji || '')}`
  const empty = failed || (data && !items.length)
  const bars = it ? wave(it.id) : []
  const lit = Math.round(progress * BARS)
  const reading = word.reading && word.reading !== word.kanji ? word.reading : ''
  return createPortal(
    <div className="it-sheet-back" onClick={onClose} onPointerDown={stop} onTouchStart={stop}>
      <div className="it-sheet anime-sheet" role="dialog" aria-modal="true" aria-label={t('animeBtn')} onClick={stop}>
        <div className="anime-head">
          <div>
            <h3><span aria-hidden="true">🎬</span> {t('animeBtn')}</h3>
            <p className="anime-sub"><span className="anime-word jp" lang="ja" dir="ltr">
              {word.kanji}{reading && <small>【{reading}】</small>}</span>
              {gloss && <span className="anime-gloss">{gloss}</span>}</p>
          </div>
          <button type="button" className="anime-x" onClick={onClose} aria-label={t('close')}><Icon name="x" size={18} /></button>
        </div>

        <div className="anime-card-wrap">
          <CatSprite name={CAT} size={74} className="anime-cat" />
          <div className={`anime-card ${showEn ? 'is-revealed' : ''}`} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            {!data && !failed && <div className="anime-skeleton" role="status" aria-label={t('animeLoading')}>
              <div className="anime-skel-top"><i /><span><b /><b /></span></div>
              <div className="anime-skel-line" /><div className="anime-skel-line is-short" />
            </div>}
            {empty && <p className="anime-note">{data && !data.on ? t('animeOnSite')
              : data?.why === 'user' ? t('animeLimit')
              : (failed || ['error', 'busy'].includes(data?.why)) ? t('animeLater') : t('animeNone')}</p>}
            {it && (
              <>
                <div className="anime-top">
                  <div className="anime-thumb">
                    {it.image && !noPic[it.id]
                      ? <img src={it.image} alt="" referrerPolicy="no-referrer" onError={() => setNoPic(p => ({ ...p, [it.id]: true }))} />
                      : <Icon name="film" size={24} />}
                  </div>
                  <div className="anime-meta">
                    {it.show && <span className="anime-chip" dir="ltr"><bdi>{it.show}</bdi>{it.episode ? ` · ${t('animeEp', it.episode)}` : ''}</span>}
                    {items.length > 1 && <span className="anime-dots" dir="ltr">
                      <button type="button" className="anime-arrow is-prev" disabled={index === 0}
                        onClick={() => go(index - 1)} aria-label={t('animePrev')}><Icon name="chev" size={14} /></button>
                      {items.map((x, i) => <button key={x.id} type="button" className={`anime-dot ${i === index ? 'is-on' : ''}`}
                        onClick={() => go(i)} aria-label={`${num(i + 1)} / ${num(items.length)}`} />)}
                      <button type="button" className="anime-arrow" disabled={index === items.length - 1}
                        onClick={() => go(index + 1)} aria-label={t('animeNext')}><Icon name="chev" size={14} /></button>
                    </span>}
                  </div>
                </div>

                <div className="anime-say" role="button" tabIndex={it.audio ? 0 : -1} aria-label={t('animeAgain')}
                  onClick={() => play(0)} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), play(0))}>
                  <Line ja={it.ja} progress={progress} on={playing || (progress > 0 && progress < 1)} />
                </div>

                {it.audio && <div className="anime-player" dir="ltr">
                  <button type="button" className={`anime-pp ${playing ? 'is-on' : ''}`} onClick={() => play()} aria-label={t('animePlay')}>
                    {playing ? <span className="anime-pause" aria-hidden="true"><i /><i /></span> : <Icon name="play" size={16} />}
                  </button>
                  <span className={`anime-wave ${playing ? 'is-on' : ''}`} role="presentation"
                    onClick={e => { const r = e.currentTarget.getBoundingClientRect(); seek((e.clientX - r.left) / r.width) }}>
                    {bars.map((h, i) => <i key={i} className={i < lit ? 'is-lit' : ''} style={{ height: `${Math.round(h * 100)}%` }} />)}
                  </span>
                  <button type="button" className="anime-mini" onClick={() => play(0)} aria-label={t('animeAgain')} title={t('animeAgain')}>
                    <Icon name="replay" size={15} /></button>
                  <button type="button" className={`anime-mini ${slow ? 'is-on' : ''}`} aria-pressed={slow} onClick={() => setSlow(v => !v)}
                    aria-label={`${t('animeSlow')} 0.75×`} title={`${t('animeSlow')} 0.75×`}><span aria-hidden="true">🐢</span></button>
                </div>}

                {(meaning || waiting) && <button type="button" className={`anime-meaning ${showEn ? 'is-open' : ''}`} aria-expanded={showEn}
                  aria-label={showEn ? undefined : t('animeShowEn')}
                  onClick={() => { setShowEn(v => !v); if (!showEn) track('anime_meaning') }}>
                  {waiting
                    ? <span className="anime-trans is-wait" aria-busy="true"><i /><i /></span>
                    : <span className="anime-trans" dir={mLang === 'fa' ? 'rtl' : 'ltr'} lang={mLang}>
                        {(([a, b, c]) => <>{a}{b && <mark className="anime-hl">{b}</mark>}{c}</>)(marked(meaning, mGloss))}
                      </span>}
                  {!showEn && <span className="anime-tap" aria-hidden="true">👆</span>}
                </button>}
              </>
            )}
          </div>
        </div>

        {empty
          ? <button type="button" className="btn" onClick={() => { openLink(link); track('anime_site') }}>{t('animeOpenSite')}</button>
          : <button type="button" className="anime-credit" onClick={() => { openLink(link); track('anime_site') }}>
              {t('animeCredit')}
            </button>}
      </div>
    </div>, document.body)
}

/** The "See it in anime" pill. word: {id, kanji, reading, src?} (src 'it' for the IT section).
 *  Hidden for words with no Japanese to search, and for words searched lately with no lines.
 *  variant="card" (the word page): a card with the first scene's picture and show when the server
 *  already has them. */
export default function AnimeButton({ word, variant = 'pill' }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  const [empty, setEmpty] = useState(false)
  const [hint, setHint] = useState(null)
  const btn = useRef(null)
  const ok = !!word?.id && /[\u3040-\u30ff\u4e00-\u9fff]/.test(word.kanji || word.reading || '')
  useEffect(() => {                  // look it up once the button is on screen
    setEmpty(false)
    setHint(ok ? cache.get(keyOf(word)) || null : null)
    if (!ok || !btn.current) return
    let live = true
    const look = () => peek(word).then(got => {
      if (!live) return
      setEmpty(got === 'empty')
      if (got === 'lines') setHint(cache.get(keyOf(word)) || null)
    })
    if (!('IntersectionObserver' in window)) { look(); return () => { live = false } }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); look() } })
    io.observe(btn.current)
    return () => { live = false; io.disconnect() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok, word?.id, word?.src])
  if (!ok || (empty && !open)) return null
  const go = e => { e.stopPropagation(); unlockAudio(); setOpen(true) }
  const first = hint?.items?.[0]
  return (
    <>
      {variant === 'card' ? (
        <button ref={btn} type="button" className="ws-anime" data-track="anime" onClick={go} onPointerDown={stop}>
          <span className="ws-anime-pic">
            {first?.image ? <img src={first.image} alt="" referrerPolicy="no-referrer" /> : <Icon name="film" size={26} />}
            <span className="ws-anime-play"><Icon name="play" size={14} /></span>
          </span>
          <span className="ws-anime-text">
            <b>{t('animeCredit')}</b>
            <small dir="ltr">{first?.show ? <bdi>{first.show}{first.episode ? ` · ${t('animeEp', first.episode)}` : ''}</bdi> : t('animeBtn')}</small>
          </span>
          <span className="ws-anime-wave" aria-hidden="true">{wave(word.id).slice(0, 12).map((h, i) => <i key={i} style={{ height: `${Math.round(h * 100)}%` }} />)}</span>
        </button>
      ) : (
        <button ref={btn} type="button" className="word-voice is-pill anime-btn" data-track="anime"
          onClick={go} onPointerDown={stop}>
          <Icon name="film" size={18} /><span>{t('animeBtn')}</span>
        </button>
      )}
      {open && <Sheet word={word} onClose={() => setOpen(false)} />}
    </>
  )
}
