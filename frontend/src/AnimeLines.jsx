// "See it in anime": a few short anime lines that use the word, from Nadeshiko (nadeshiko.co).
// Nothing is fetched until the button is tapped (their free key has a monthly quota).
// Pictures, audio and the clip (on tap) play straight from Nadeshiko's servers.
// Without a key on the server, or with no lines, the sheet offers a link to their website.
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

function Line({ it, playing, onPlay, onVideo }) {
  const { t } = useT()
  const [noPic, setNoPic] = useState(false)
  const [video, setVideo] = useState(false)          // the clip replaces the picture once tapped
  const [noVideo, setNoVideo] = useState(false)
  const vid = useRef(null)
  useEffect(() => onStopSounds(() => vid.current?.pause()), [])
  const canVideo = !!it.video && !noVideo
  function tapPic() {
    if (canVideo) { onVideo(); setVideo(true); track('anime_video') }
    else if (it.audio) onPlay(it)
  }
  return (
    <li className="anime-line">
      {video && canVideo ? (
        <video ref={vid} className="anime-video" src={it.video} poster={it.image || undefined} autoPlay playsInline controls
          preload="auto" onError={() => { setNoVideo(true); setVideo(false) }} />
      ) : it.image && !noPic && (
        <button type="button" className="anime-pic" onClick={tapPic} aria-label={t('animePlay')}>
          <img src={it.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setNoPic(true)} />
          {(canVideo || it.audio) && <span className={`anime-play ${playing ? 'is-on' : ''}`}><Icon name={playing ? 'sound' : 'play'} size={18} /></span>}
        </button>
      )}
      <p className="anime-ja jp" lang="ja" dir="ltr">
        {it.ja.map(([text, mark], i) => mark ? <mark key={i}>{text}</mark> : <span key={i}>{text}</span>)}
        {it.audio && !video && (noPic || !it.image) && (
          <button type="button" className={`word-voice ${playing ? 'is-on' : ''}`} aria-label={t('animePlay')} onClick={() => onPlay(it)}>
            <Icon name="sound" size={16} />
          </button>
        )}
      </p>
      {it.en && <p className="anime-en" dir="ltr" lang="en">{it.en}</p>}
      {it.show && <p className="anime-show"><bdi>{it.show}</bdi>{it.episode ? <> · {t('animeEp', it.episode)}</> : null}</p>}
    </li>
  )
}

function Sheet({ word, onClose }) {
  const { t } = useT()
  const [data, setData] = useState(cache.get(word.id) || null)
  const [failed, setFailed] = useState(false)
  const [playing, setPlaying] = useState(null)
  const audio = useRef(null)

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

  function play(it) {
    if (playing === it.id) { audio.current?.pause(); setPlaying(null); return }
    stopAllSounds()
    if (!audio.current) {
      audio.current = new Audio()
      audio.current.addEventListener('ended', () => setPlaying(null))
      audio.current.addEventListener('error', () => setPlaying(null))
    }
    audio.current.src = it.audio
    audio.current.play().then(() => setPlaying(it.id)).catch(() => setPlaying(null))
    track('anime_play')
  }

  const items = data?.items || []
  const link = data?.link || `https://nadeshiko.co/en/search/${encodeURIComponent(word.kanji || '')}`
  return createPortal(
    <div className="it-sheet-back" onClick={onClose} onPointerDown={stop} onTouchStart={stop}>
      <div className="it-sheet anime-sheet" role="dialog" aria-modal="true" aria-label={t('animeTitle')} onClick={stop}>
        <div className="anime-head">
          <h3>{t('animeTitle')}</h3>
          <span className="anime-word jp" lang="ja">{word.kanji}</span>
        </div>
        {!data && !failed && <p className="anime-note" role="status">{t('animeLoading')}</p>}
        {(failed || (data && !items.length)) && (
          <p className="anime-note">{data && !data.on ? t('animeOnSite') : t('animeNone')}</p>
        )}
        {items.length > 0 && <ul className="anime-list">{items.map(it =>
          <Line key={it.id} it={it} playing={playing === it.id} onPlay={play} onVideo={stopAllSounds} />)}</ul>}
        {(failed || (data && !items.length))
          ? <button type="button" className="btn" onClick={() => { openLink(link); track('anime_site') }}>{t('animeOpenSite')}</button>
          : <button type="button" className="anime-credit" onClick={() => { openLink(link); track('anime_site') }}>
              {t('animeFrom')} <b>Nadeshiko</b> <Icon name="chev" size={14} />
            </button>}
        <button className="btn-plain" onClick={onClose}>{t('close')}</button>
      </div>
    </div>, document.body)
}

/** The "See it in anime" pill. Hidden for one-kana words and the user's own words without Japanese. */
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
