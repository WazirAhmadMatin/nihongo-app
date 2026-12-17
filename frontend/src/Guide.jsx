// "How it works": three short cards that explain the daily flow. Opens by itself the first time,
// and again from the ? button on Home.
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { useT } from './i18n'
import { Art } from './art'
import CatSprite from './CatSprite'
import { useBack } from './hooks/useTelegram'

const KEY = 'guideSeen'
export const STEPS = [
  { art: 'sticker_hello', id: 'welcome', sprite: 'wave' },
  { art: 'notebook',      id: 'review' },
  { art: 'quiz_meaning',  id: 'hearts' },
]   // paw points and level medals are explained where they first appear (quiz results, Progress)

export function guideSeen() {
  try { return !!localStorage.getItem(KEY) } catch { return true }      // no storage: don't nag
}

export default function Guide({ onClose }) {
  const { t, num } = useT()
  const [i, setI] = useState(0)
  const btn = useRef(null)
  const step = STEPS[i], last = i === STEPS.length - 1
  const [title, body] = t(`guide_${step.id}`)

  function close() {
    try { localStorage.setItem(KEY, '1') } catch { /* storage off */ }
    onClose()
  }
  useBack(() => (i > 0 ? setI(i - 1) : close()))     // Telegram's back: the card before, then closed
  useEffect(() => { btn.current?.focus() }, [i])
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  return createPortal(   // on <body>: the screen's slide-in would put it under the tab bar
    <div className="bp-backdrop guide" role="dialog" aria-modal="true" aria-labelledby="guide-title" onClick={e => e.target === e.currentTarget && close()}>
      <div className="bp-card guide-card" key={i}>
        <button className="guide-skip" onClick={close}>{last ? t('close') : t('guideSkip')}</button>
        {step.sprite ? <CatSprite name={step.sprite} size={150} className="guide-cat" />
          : <Art id={step.art} size={step.art === 'icon_paw' ? 96 : 136} className="guide-art" />}
        <p className="guide-step">{t('stepOf', num(i + 1), num(STEPS.length))}</p>
        <h2 id="guide-title" className="bp-title">{title}</h2>
        <p className="bp-body">{body}</p>
        <div className="guide-dots" aria-hidden="true">
          {STEPS.map((s, k) => <span key={s.id} className={k === i ? 'is-on' : ''} />)}
        </div>
        <div className="guide-nav">
          {i > 0 && <button className="btn-plain" onClick={() => setI(i - 1)}>{t('back')}</button>}
          <button ref={btn} className="btn" onClick={() => (last ? close() : setI(i + 1))}>{last ? t('guideGo') : t('next')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
