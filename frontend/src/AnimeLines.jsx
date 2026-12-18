// "See it in anime": short anime lines that use the word, from Nadeshiko (nadeshiko.co).
// The "Focus card" (Matin's pick): one scene at a time in a glowing card. A thumbnail with the show
// and episode, dots, a big line with furigana and the word marked, a waveform you can scrub, the
// English blurred until tapped, Again / Slow, Previous / Next (or swipe), and a cat peeking over
// the card. Nothing is fetched until the button is tapped (their free key has a monthly quota).
// Pictures and audio play straight from Nadeshiko's servers (Nadeshiko has no video clips).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from './api'
import CatSprite, { hasSprite } from './CatSprite'
import Icon from './Icon'
import { useT } from './i18n'
import { onStopSounds, stopAllSounds } from './sounds'
import { track } from './track'

const cache = new Map()            // word id → answer, for this visit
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

// The line, lit up to `progress` (0–1) like karaoke while it plays. Pieces of the word sit in one box.
function Line({ ja, progress, on }) {
  const total = ja.reduce((n, p) => n + p[0].length, 0) || 1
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
    <p className={`anime-ja jp ${on ? 'is-on' : ''}`} lang="ja" dir="ltr">
      {groups.map((g, i) => g.mark
        ? <span key={i} className="is-mark">{g.pieces.map((p, j) => piece(p, j))}</span>
        : g.pieces.map((p, j) => piece(p, `${i}-${j}`)))}
    </p>
  )
}

function Sheet({ word, onClose }) {
  const { t, num } = useT()
  const [data, setData] = useState(cache.get(word.id) || null)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [slow, setSlow] = useState(false)
  const [showEn, setShowEn] = useState(false)
  const [index, setIndex] = useState(0)
  const [noPic, setNoPic] = useState({})
  const audio = useRef(null)
  const touch = useRef(null)

  useEffect(() => {
    if (data) return
    let live = true
    api.anime(word.id).then(d => { if (!live) return; if (d.items?.length) cache.set(word.id, d); setData(d) })
      .catch(() => live && setFailed(true))
    return () => { live = false }
  }, [word.id, data])

  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    const off = onStopSounds(() => { audio.current?.pause(); setPlaying(false) })
    return () => { window.removeEventListener('keydown', k); off(); audio.current?.pause() }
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
    if (!audio.current) {
      const a = audio.current = new Audio()
      a.addEventListener('ended', () => { setProgress(1); setPlaying(false) })
      a.addEventListener('pause', () => setPlaying(false))
      a.addEventListener('playing', () => setPlaying(true))
      a.addEventListener('error', () => setPlaying(false))
    }
    const a = audio.current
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
    setPlaying(false); setProgress(0); setIndex(i)
    track('anime_next')
  }
  const onTouchStart = e => { touch.current = e.touches[0].clientX }
  const onTouchEnd = e => {
    if (touch.current == null) return
    const dx = e.changedTouches[0].clientX - touch.current
    touch.current = null
    if (Math.abs(dx) > 50) go(index + (dx < 0 ? 1 : -1))
  }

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
            <p className="anime-sub">{t('animeYourWord')} <span className="anime-word jp" lang="ja" dir="ltr">
              {word.kanji}{reading && <small>【{reading}】</small>}</span></p>
          </div>
          <button type="button" className="anime-x" onClick={onClose} aria-label={t('close')}><Icon name="x" size={18} /></button>
        </div>

        <div className="anime-card-wrap">
          <CatSprite name={CAT} size={74} className="anime-cat" />
          <div className="anime-card" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
            {!data && !failed && <div className="anime-skeleton" role="status" aria-label={t('animeLoading')}>
              <div className="anime-skel-top"><i /><span><b /><b /></span></div>
              <div className="anime-skel-line" /><div className="anime-skel-line is-short" />
            </div>}
            {empty && <p className="anime-note">{data && !data.on ? t('animeOnSite') : t('animeNone')}</p>}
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
                      {items.map((x, i) => <button key={x.id} type="button" className={i === index ? 'is-on' : ''}
                        onClick={() => go(i)} aria-label={`${num(i + 1)} / ${num(items.length)}`} />)}
                      <small>({num(index + 1)} / {num(items.length)})</small>
                    </span>}
                  </div>
                  <button type="button" className="anime-top-play" onClick={() => play()} disabled={!it.audio} aria-label={t('animePlay')}>
                    <Icon name={playing ? 'sound' : 'play'} size={18} />
                  </button>
                </div>

                <Line ja={it.ja} progress={progress} on={playing || (progress > 0 && progress < 1)} />

                {it.audio && <div className="anime-player" dir="ltr">
                  <button type="button" className={`anime-pp ${playing ? 'is-on' : ''}`} onClick={() => play()} aria-label={t('animePlay')}>
                    {playing ? <span className="anime-pause" aria-hidden="true"><i /><i /></span> : <Icon name="play" size={16} />}
                  </button>
                  <span className={`anime-wave ${playing ? 'is-on' : ''}`} aria-hidden="true">
                    {bars.map((h, i) => <i key={i} className={i < lit ? 'is-lit' : ''} style={{ height: `${Math.round(h * 100)}%` }} />)}
                  </span>
                  <input type="range" className="anime-scrub" min="0" max="1000" value={Math.round(progress * 1000)}
                    onChange={e => seek(Number(e.target.value) / 1000)} aria-label={t('animePlay')}
                    style={{ '--p': `${progress * 100}%` }} />
                </div>}

                {it.en && <button type="button" className={`anime-meaning ${showEn ? 'is-open' : ''}`} aria-expanded={showEn}
                  onClick={() => { setShowEn(v => !v); if (!showEn) track('anime_meaning') }}>
                  <span className="anime-meaning-title">{showEn ? t('animeHideEn') : t('animeShowEn')}</span>
                  <span className="anime-en" dir="ltr" lang="en">{it.en}</span>
                  <span className="anime-tap" aria-hidden="true">👆</span>
                </button>}
              </>
            )}
          </div>
        </div>

        {it && <>
          <div className="anime-tools">
            <button type="button" className="anime-tool" disabled={!it.audio} onClick={() => play(0)}>
              <span>{t('animeAgain')}</span><Icon name="replay" size={18} />
            </button>
            <button type="button" className={`anime-tool ${slow ? 'is-on' : ''}`} aria-pressed={slow} onClick={() => setSlow(v => !v)}>
              <span aria-hidden="true">🐢</span><span>{t('animeSlow')} <small dir="ltr">0.75×</small></span>
            </button>
          </div>
          {items.length > 1 && <div className="anime-nav">
            <button type="button" className="anime-step is-prev" disabled={index === 0} onClick={() => go(index - 1)}>
              <Icon name="chev" size={16} /><span>{t('animePrev')}</span>
            </button>
            <button type="button" className="anime-step" disabled={index === items.length - 1} onClick={() => go(index + 1)}>
              <span>{t('animeNext')}</span><Icon name="chev" size={16} />
            </button>
          </div>}
        </>}

        {empty
          ? <button type="button" className="btn" onClick={() => { openLink(link); track('anime_site') }}>{t('animeOpenSite')}</button>
          : <button type="button" className="anime-credit" onClick={() => { openLink(link); track('anime_site') }}>
              {t('animeCredit')}
            </button>}
      </div>
    </div>, document.body)
}

/** The "See it in anime" pill. Hidden for words with no Japanese to search. */
export default function AnimeButton({ word }) {
  const { t } = useT()
  const [open, setOpen] = useState(false)
  if (!word?.id || !/[\u3040-\u30ff\u4e00-\u9fff]/.test(word.kanji || word.reading || '')) return null
  return (
    <>
      <button type="button" className="word-voice is-pill anime-btn" data-track="anime"
        onClick={e => { e.stopPropagation(); setOpen(true) }} onPointerDown={stop}>
        <Icon name="film" size={18} /><span>{t('animeBtn')}</span>
      </button>
      {open && <Sheet word={word} onClose={() => setOpen(false)} />}
    </>
  )
}
