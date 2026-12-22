// The page of a played grammar lesson (data/grammar/scenes.txt), whose last line stays empty until the
// learner has built it. Five kinds: a manga, Cat News (the headline is missing), a chat (Tora's answer is
// missing), a manga that ends with a sign, and an old story, whose last line is the famous one.
// Our own cats and places, in black and white; only our hero is in colour.
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import CatSprite from '../CatSprite'
import Jp from './Jp'
import { Place, Prop, Ending, isPhoto } from './art'
import { GS } from './strings'

const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)
const NAMES = { neko: 'トラ', hai: 'ソラ', kuro: 'クロ' }

// The phrases of a line; a bubble may break between them, never inside one
export const Phrases = ({ line }) => line.map((segs, i) => <span key={i} className="mg-phrase"><Jp segs={segs} /></span>)

const Meaning = ({ x, className = 'mg-tr' }) => {
  const { lang } = useT()
  return <span className={className} dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(x, lang)}</span>
}

function Empty({ className }) {
  const { lang } = useT()
  return <span className={className} role="img" aria-label={(GS[lang] || GS.en).emptyBubble}>？？？</span>
}

function Bubble({ x, side, open, onTap }) {
  return (
    <button type="button" className={`mg-bubble from-${side}`} aria-expanded={open} onClick={onTap}>
      <Phrases line={x.line} />
    </button>
  )
}

function Panel({ x, wide, open, onTap }) {
  const [bg, extra = ''] = x.bg.split(' ')
  const prop = extra.startsWith('*') ? extra.slice(1) : extra === 'curry' ? 'curry' : null
  return (
    <div className={`mg-panel ${wide ? 'is-wide' : ''} ${isPhoto(bg) ? 'has-place' : bg === 'dots' || bg === 'noren' ? 'has-dots' : ''}`}>
      <Place bg={x.bg} />
      {prop && <Prop name={prop} className={x.side === 'left' ? 'at-right' : 'at-left'} />}
      <CatSprite name={x.sprite} frame={x.frame} size={wide ? 112 : 88} className={`mg-cat is-${x.who} at-${x.side}`} />
      <Bubble x={x} side={x.side} open={open} onTap={onTap} />
      {open && <Meaning x={x} />}
    </div>
  )
}

function Comic({ scene, done, open, tap, last }) {
  const x = scene.last, sign = scene.kind === 'sign'
  return (
    <div className="mg-page" dir="rtl">
      {scene.panels.map((p, i) => <Panel key={i} x={p} wide={i === 0} open={open === i} onTap={() => tap(i)} />)}
      <div ref={last} className={`mg-panel is-wide is-last ${done ? 'is-done' : ''} ${sign ? 'is-sign has-dots' : x.bg === 'tea' ? 'has-dots' : ''}`}>
        {sign ? <>
          <div className="mg-board">{done
            ? <button type="button" aria-expanded={open === 3} onClick={() => tap(3)}><Phrases line={x.line} /></button> : <Empty />}</div>
          {done && <Ending x={x} size={112} />}
          {done && open === 3 && <Meaning x={x} />}
        </> : done ? <>
          <Ending x={x} />
          <Bubble x={x} side="left" open={open === 3} onTap={() => tap(3)} />
          {open === 3 && <Meaning x={x} />}
        </> : <>
          <Place bg="rays" />
          <CatSprite name="oops" frame={4} size={112} className="mg-cat is-shadow at-left" />
          <Empty className="mg-bubble is-empty from-left" />
        </>}
      </div>
    </div>
  )
}

const Still = ({ x }) => <div className={`mg-panel is-wide is-still ${isPhoto(x.bg) ? 'has-place' : ''} ${x.bg.startsWith('noren') ? 'has-dots' : ''}`}><Ending x={x} size={112} /></div>

// A line of a newspaper or an old book: tap for its meaning
const Line = ({ x, open, onTap, className }) => (
  <button type="button" className={className} aria-expanded={open} onClick={onTap}><Phrases line={x.line} /></button>
)

function News({ scene, done, open, tap, last }) {
  const [photo, ...text] = scene.panels, x = scene.last
  return (
    <div className="nw-page">
      <div className="nw-head jp" lang="ja" dir="ltr"><b>ねこニュース</b></div>
      <div ref={last} className="nw-title" dir="ltr">
        {done ? <Line x={x} open={open === 3} onTap={() => tap(3)} className="nw-headline" /> : <Empty className="nw-headline is-empty" />}
        {done && open === 3 && <Meaning x={x} className="nw-tr" />}
      </div>
      {done ? <Still x={x} /> : <div className={`mg-panel is-wide is-still ${isPhoto(photo.bg) ? 'has-place' : ''} ${photo.bg === 'noren' ? 'has-dots' : ''}`}>
        <Place bg={photo.bg} />
        {photo.bg.includes('*') && <Prop name={photo.bg.split('*')[1]} className="at-right" />}
        <CatSprite name={photo.sprite} frame={photo.frame} size={112} className={`mg-cat is-${photo.who} at-left`} />
      </div>}
      <div className="nw-text">
        {[photo, ...text].map((p, i) => <div key={i} dir="ltr">
          <Line x={p} open={open === i} onTap={() => tap(i)} className="nw-line" />
          {open === i && <Meaning x={p} className="nw-tr" />}
        </div>)}
      </div>
    </div>
  )
}

function Chat({ scene, done, open, tap, last }) {
  const x = scene.last
  const Msg = ({ who, sprite, frame, i, y }) => (
    <div className={`ch-row ${who === 'neko' ? 'is-me' : ''}`} dir="ltr">
      <CatSprite name={sprite} frame={frame} size={42} className={`ch-face is-${who}`} />
      <div className="ch-msg">
        {y ? <button type="button" aria-expanded={open === i} onClick={() => tap(i)}><Phrases line={y.line} /></button> : <Empty className="is-empty" />}
        {y && open === i && <Meaning x={y} className="ch-tr" />}
      </div>
    </div>
  )
  return (
    <div className="ch-page">
      <div className="ch-head jp" lang="ja" dir="ltr">{NAMES.hai}</div>
      {scene.panels.map((p, i) => Msg({ ...p, i, y: p }))}
      <div ref={last}>{Msg({ who: 'neko', sprite: 'wave', frame: 5, i: 3, y: done ? x : null })}</div>
      {done && <Still x={x} />}
    </div>
  )
}

function OldStory({ scene, done, open, tap, last }) {
  const { lang } = useT()
  const x = scene.last
  const shown = open == null ? null : open === 3 ? x : scene.panels[open]
  return (
    <div className="ol-page">
      <div className="ol-text" dir="ltr">
        {scene.panels.map((p, i) => <Line key={i} x={p} open={open === i} onTap={() => tap(i)} className="ol-line" />)}
        {done ? <Line x={x} open={open === 3} onTap={() => tap(3)} className="ol-line is-last" /> : <Empty className="ol-line is-empty" />}
      </div>
      <p className="ol-tr" role="status" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{shown ? own(shown, lang) : '\u00a0'}</p>
      {done && <div ref={last}><Still x={x} /></div>}
      <p className="ol-source"><bdi className="jp" lang="ja">{scene.source.jp}</bdi>{own(scene.source, lang)}</p>
    </div>
  )
}

const PAGES = { manga: Comic, sign: Comic, news: News, chat: Chat, old: OldStory }

// done: the learner has built the last line
export default function Manga({ scene, done = false }) {
  const [open, setOpen] = useState(done ? 3 : null)        // the line whose meaning is shown
  const tap = i => setOpen(o => (o === i ? null : i))
  const last = useRef(null)
  // the ending can be below the edge of a small phone: bring it into view
  useEffect(() => {
    if (!done || scene.kind === 'news') return
    const t = setTimeout(() => last.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 450)
    return () => clearTimeout(t)
  }, [done])
  const Page = PAGES[scene.kind]
  return <Page scene={scene} done={done} open={open} tap={tap} last={last} />
}
