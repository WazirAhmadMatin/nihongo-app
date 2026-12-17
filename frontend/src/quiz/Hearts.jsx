// Hearts: 10 a day; a wrong quiz answer costs one (see backend userdb.hearts).
import CatSprite from '../CatSprite'
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useT } from '../i18n'
import { useMe } from '../levels'
import { artUrl } from '../art'
import { navigate } from '../hooks/useTelegram'

export function HeartRow({ hearts, max = 10, small = false }) {
  const { t, num } = useT()
  if (small) return (                       // in the quiz bar: one heart and the count
    <span className="hearts is-small is-count" role="img" aria-label={t('heartsLeft', hearts, max)}>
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

// No hearts left: wait, review to earn one, or refill with paw points.
export function OutOfHearts({ hearts, onRefilled, onBack, ended = false }) {
  const { t, num } = useT()
  const { me, reload } = useMe()
  const left = useCountdown(hearts?.next_in ?? null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const cost = hearts?.refill_cost ?? 100
  const paw = me?.rewards?.paw ?? 0
  async function refill() {
    setBusy(true); setErr(null)
    try { const d = await api.refillHearts(); reload?.(); onRefilled?.(d.hearts) }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }
  return (
    <div className="no-hearts" role="status">
      <CatSprite name="nap" size={ended ? 104 : 150} />
      <h2>{ended ? t('outOfHeartsEnded') : t('outOfHearts')}</h2>
      <HeartRow hearts={0} max={hearts?.max || 10} />
      <p className="no-hearts-sub">{left != null ? t('nextHeartIn', fmtWait(left, t)) : ''}</p>
      <div className="no-hearts-ways">
        <button className="btn" onClick={() => navigate('review')}>{t('reviewForHearts')}</button>
        <button className="btn-plain" onClick={refill} disabled={busy || paw < cost}>
          {t('refillFor', num(cost))} <small>{t('youHavePaw', num(paw))}</small>
        </button>
        {onBack && <button className="btn-text" onClick={onBack}>{t('back')}</button>}
      </div>
      {err && <p className="note" style={{ color: 'var(--danger)' }}>{err}</p>}
      <p className="note">{t('heartsHow')}</p>
    </div>
  )
}
