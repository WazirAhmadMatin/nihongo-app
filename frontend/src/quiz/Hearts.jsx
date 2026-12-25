// Hearts: 10 a day; a wrong quiz answer costs one (see backend userdb.hearts).
import CatSprite from '../CatSprite'
import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { artUrl } from '../art'
import { navigate } from '../hooks/useTelegram'
import { glowRise } from '../fx/spark'

export function HeartRow({ hearts, max = 10, small = false }) {
  const { t, num } = useT()
  const had = useRef(hearts), box = useRef(null)
  useEffect(() => {                         // the lost heart floats off
    if (small && hearts < had.current) glowRise(box.current, { hearts: true, many: 1, big: 15, x: .25, wide: 4, high: 24, lasts: 1.6 })
    had.current = hearts
  }, [hearts, small])
  if (small) return (                       // in the quiz bar: one heart and the count
    <span ref={box} className="hearts is-small is-count" role="img" aria-label={t('heartsLeft', hearts, max)}>
      <img className={hearts > 0 ? 'h-on' : 'h-off'} alt="" src={artUrl(hearts > 0 ? 'icon_heart' : 'icon_heart_empty')}
        width={16} height={16} draggable={false} key={hearts} />
      <b>{num(hearts)}</b>
    </span>
  )
  return (
    <span className={`hearts ${small ? 'is-small' : ''}`} role="img" aria-label={t('heartsLeft', hearts, max)}>
      {Array.from({ length: max }, (_, i) => <img key={i} className={i < hearts ? 'h-on' : 'h-off'} alt=""
        src={artUrl(i < hearts ? 'icon_heart' : 'icon_heart_empty')} width={small ? 15 : 22} height={small ? 15 : 22} draggable={false} />)}
      {hearts > max && <b className="hearts-extra">+{num(hearts - max)}</b>}
    </span>
  )
}

// "3 h 12 min" until the next heart, counting down
export function useCountdown(seconds) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    setLeft(seconds)
    if (seconds == null) return
    const start = Date.now()
    const id = setInterval(() => setLeft(Math.max(0, seconds - Math.floor((Date.now() - start) / 1000))), 1000)
    return () => clearInterval(id)
  }, [seconds])
  return left
}

export function fmtWait(s, t) {
  if (s == null) return ''
  const h = Math.floor(s / 3600), m = Math.ceil((s % 3600) / 60)
  return h ? t('hm', h, m === 60 ? 59 : m) : t('mins', Math.max(1, m))
}

// No hearts left: review cards to earn one, or wait.
export function OutOfHearts({ hearts, onBack, ended = false }) {
  const { t } = useT()
  const left = useCountdown(hearts?.next_in ?? null)
  return (
    <div className="no-hearts" role="status">
      <CatSprite name="nap" size={ended ? 104 : 150} />
      <h2>{ended ? t('outOfHeartsEnded') : t('outOfHearts')}</h2>
      <HeartRow hearts={0} max={hearts?.max || 10} />
      <p className="no-hearts-sub">{left != null ? t('nextHeartIn', fmtWait(left, t)) : ''}</p>
      <div className="no-hearts-ways">
        <button className="btn" onClick={() => navigate('review')}>{t('reviewForHearts')}</button>
        {onBack && <button className="btn-text" onClick={onBack}>{t('back')}</button>}
      </div>
      <p className="note">{t('heartsHow')}</p>
    </div>
  )
}
