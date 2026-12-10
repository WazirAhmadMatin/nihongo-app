// Shown instead of the app to people who aren't in the channel yet (backend channel.py)
import { useState } from 'react'
import { useT } from './i18n'
import CatClip from './CatClip'
import { api } from './api'

export default function JoinGate({ info }) {
  const { t } = useT()
  const [busy, setBusy] = useState(false)
  const [still, setStill] = useState(false)

  function join() {
    const tg = window.Telegram?.WebApp
    if (tg?.openTelegramLink && info.url?.startsWith('https://t.me/')) tg.openTelegramLink(info.url)
    else window.open(info.url, '_blank', 'noopener')
  }
  async function check() {
    setBusy(true); setStill(false)
    try {
      const r = await api.channelCheck()
      if (r.member) { window.location.reload(); return }
      setStill(true)
    } catch { setStill(true) }
    setBusy(false)
  }

  return (
    <div className="join-gate" role="main">
      <CatClip name="cat_wave" size={176} />
      <h1>{t('joinTitle')}</h1>
      <p>{t('joinBody', '\u2068' + info.channel + '\u2069')}</p>   {/* isolated: @name reads right in Persian */}
      {info.url && <button className="btn" onClick={join}>{t('joinBtn')}</button>}
      <button className="btn-plain" onClick={check} disabled={busy}>{busy ? '…' : t('joinedBtn')}</button>
      {still && <p className="join-still" role="status">{t('joinStill')}</p>}
    </div>
  )
}
