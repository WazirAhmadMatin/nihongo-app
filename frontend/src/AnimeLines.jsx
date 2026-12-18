// "See it in anime": short anime lines that use the word, from Nadeshiko (nadeshiko.co).
// A listening card: one scene at a time (swipe for the next), the picture is the player, the line
// lights up as it plays, furigana over kanji, Again / Slow, and the English hidden until asked.
// Nothing is fetched until the button is tapped (their free key has a monthly quota).
// Pictures and audio play straight from Nadeshiko's servers (Nadeshiko has no video clips).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from './api'
import Icon from './Icon'
import { useT } from './i18n'
import { onStopSounds, stopAllSounds } from './sounds'
import { track } from './track'

const cache = new Map()            // word id → answer, for this visit

function openLink(url) {
  const tg = window.Telegram?.WebApp
  if (tg?.initData && tg.openLink) tg.openLink(url)
  else window.open(url, '_blank', 'noopener')
}

// Clicks inside the sheet must not reach the card behind it (a portal still bubbles in React)
const stop = e => e.stopPropagation()

// The line, lit up to `progress` (0–1) like karaoke: each piece is lit once the audio passes its start.
function Line({ ja, progress, on }) {
  const total = ja.reduce((n, p) => n + p[0].length, 0) || 1
  let at = 0
  return (
    <p className={`anime-ja jp ${on ? 'is-on' : ''}`} lang="ja" dir="ltr">
      {ja.map(([text, mark, reading], i) => {
        const lit = on && at / total < progress
        at += text.length
        const cls = `${mark ? 'is-mark' : ''} ${lit ? 'is-lit' : ''}`
        return reading
          ? <ruby key={i} className={cls}>{text}<rt>{reading}</rt></ruby>
          : <span key={i} className={cls}>{text}</span>
      })}
    </p>
  )
}

function Scene({ it, playing, progress, onPlay, showEn }) {
  const { t } = useT()
  const [noPic, setNoPic] = useState(false)
  return (
    <div className="anime-scene">
      <button type="button" className={`anime-stage ${noPic || !it.image ? 'no-pic' : ''}`} onClick={() => it.audio && onPlay(it)}
        aria-label={t('animePlay')} disabled={!it.audio}>
        {it.image && !noPic && <img src={it.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setNoPic(true)} />}
        {it.show && <span className="anime-chip" dir="ltr"><bdi>{it.show}</bdi>{it.episode ? ` · ${t('animeEp', it.episode)}` : ''}</span>}
        {it.audio && <span className={`anime-big-play ${playing ? 'is-on' : ''}`}>
          <Icon name={playing ? 'sound' : 'play'} size={26} />
        </span>}
        {it.audio && <span className="anime-progress"><i style={{ transform: `scaleX(${playing ? progress : 0})` }} /></span>}
      </button>
      <Line ja={it.ja} progress={progress} on={playing} />
      {it.en && <p className={`anime-en ${showEn ? '' : 'is-hidden'}`} dir="ltr" lang="en" aria-hidden={!showEn}>{it.en}</p>}
    </div>
  )
}

function Sheet({ word, onClose }) {
  const { t, num } = useT()
  const [data, setData] = useState(cache.get(word.id) || null)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(null)
  const [progress, setProgress] = useState(0)
  const [slow, setSlow] = useState(false)
  const [showEn, setShowEn] = useState(false)
  const [index, setIndex] = useState(0)
  const audio = useRef(null)
  const trackRef = useRef(null)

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
    const off = onStopSounds(() => { audio.current?.pause(); setPlaying(null) })
    return () => { window.removeEventListener('keydown', k); off(); audio.current?.pause() }
  }, [onClose])

  // follow the audio smoothly (timeupdate alone moves in jumps of a quarter second)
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

  function play(it, again = false) {
    if (playing === it.id && !again) { audio.current?.pause(); setPlaying(null); return }
    stopAllSounds()
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.addEventListener('ended', () => { setProgress(1); setPlaying(null) })
      audio.current.addEventListener('error', () => setPlaying(null))
    }
    const a = audio.current
    if (a.dataset.id !== it.id) { a.src = it.audio; a.dataset.id = it.id }
    a.currentTime = 0
    a.playbackRate = slow ? 0.75 : 1
    setProgress(0)
    a.play().then(() => { a.playbackRate = slow ? 0.75 : 1; setPlaying(it.id) }).catch(() => setPlaying(null))
    track(again ? 'anime_again' : 'anime_play')
  }

  const items = data?.items || []
  const cur = items[index]

  function onScroll() {
    const el = trackRef.current
    if (!el) return
    const i = Math.round(el.scrollLeft / el.clientWidth)
    if (i !== index && i >= 0 && i < items.length) {
      setIndex(i)
      audio.current?.pause(); setPlaying(null); setProgress(0)
    }
  }
  function go(i) {
    const el = trackRef.current
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }

  const link = data?.link || `https://nadeshiko.co/en/search/${encodeURIComponent(word.kanji || '')}`
  const empty = failed || (data && !items.length)
  return createPortal(
    <div className="it-sheet-back" onClick={onClose} onPointerDown={stop} onTouchStart={stop}>
      <div className="it-sheet anime-sheet" role="dialog" aria-modal="true" aria-label={t('animeTitle')} onClick={stop}>
        <div className="anime-head">
          <h3>{t('animeTitle')}</h3>
          <span className="anime-word jp" lang="ja">{word.kanji}</span>
        </div>

        {!data && !failed && <div className="anime-skeleton" role="status" aria-label={t('animeLoading')}>
          <div className="anime-skel-pic" /><div className="anime-skel-line" /><div className="anime-skel-line is-short" />
        </div>}
        {empty && <p className="anime-note">{data && !data.on ? t('animeOnSite') : t('animeNone')}</p>}

        {items.length > 0 && (
          <>
            <div className="anime-track" ref={trackRef} onScroll={onScroll} dir="ltr">
              {items.map(it => (
                <Scene key={it.id} it={it} playing={playing === it.id} progress={playing === it.id ? progress : 0}
                  onPlay={play} showEn={showEn} />
              ))}
            </div>
            {items.length > 1 && (
              <div className="anime-dots" dir="ltr">
                {items.map((it, i) => (
                  <button key={it.id} type="button" className={i === index ? 'is-on' : ''} onClick={() => go(i)}
                    aria-label={`${num(i + 1)} / ${num(items.length)}`} />
                ))}
              </div>
            )}
            <div className="anime-tools">
              <button type="button" className="anime-tool" disabled={!cur?.audio} onClick={() => cur && play(cur, true)}>
                <Icon name="replay" size={18} /><span>{t('animeAgain')}</span>
              </button>
              <button type="button" className={`anime-tool ${slow ? 'is-on' : ''}`} aria-pressed={slow} onClick={() => setSlow(v => !v)}>
                <span aria-hidden="true">🐢</span><span>{t('animeSlow')}</span>
              </button>
              <button type="button" className={`anime-tool ${showEn ? 'is-on' : ''}`} aria-pressed={showEn}
                onClick={() => { setShowEn(v => !v); track('anime_meaning') }}>
                <Icon name="book" size={18} /><span>{showEn ? t('animeHideEn') : t('animeShowEn')}</span>
              </button>
            </div>
          </>
        )}

        {empty
          ? <button type="button" className="btn" onClick={() => { openLink(link); track('anime_site') }}>{t('animeOpenSite')}</button>
          : <button type="button" className="anime-credit" onClick={() => { openLink(link); track('anime_site') }}>
              <span>{t('animeCredit')}</span> <Icon name="chev" size={14} />
            </button>}
        <button className="btn-plain" onClick={onClose}>{t('close')}</button>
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
