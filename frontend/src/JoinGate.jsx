// Shown instead of the app to people who aren't in the channel yet (backend channel.py).
// Styled as a daily pass: the channel, its real member count, and its latest posts,
// so people see what they get before they join.
import { useEffect, useState } from 'react'
import { useT } from './i18n'
import { api } from './api'
import { JS } from './home/strings'
import './home/onboard.css'

function Preview({ p, s, lang, num }) {
  const mins = p.at ? Math.round((Date.now() / 1000 - p.at) / 60) : null
  const mean = lang === 'fa' ? (p.fa || p.en) : p.en
  return (
    <div className={`pass-post is-${p.kind}`}>
      <div className="pass-post-art"><span className="jp" lang="ja" style={{ fontSize: p.big.length <= 2 ? 34 : p.big.length <= 4 ? 25 : 19 }}>{p.big}</span></div>
      <div className="pass-post-text">
        <small>{s.kinds[p.kind] || s.kinds.word}{mins != null ? ` · ${s.ago(mins).replace(/\d+/, d => num(+d))}` : ''}</small>
        {p.reading || mean ? <b dir="auto">{p.reading && <span className="jp" lang="ja">{p.reading} </span>}{mean && `(${mean.split(/[;,،]/)[0]})`}</b> : null}
      </div>
    </div>
  )
}

export default function JoinGate({ info }) {
  const { lang, num } = useT()
  const s = JS[lang]
  const [busy, setBusy] = useState(false)
  const [still, setStill] = useState(false)
  const [pv, setPv] = useState(null)
  useEffect(() => { api.channelPreview().then(setPv).catch(() => setPv({})) }, [])
  const name = '⁨' + info.channel + '⁩'          // isolated: @name reads right in Persian
  const title = (info.channel || '').replace(/^@/, '').replace(/RN\d+$/i, '')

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
  const posts = pv?.posts || []

  return (
    <div className="join-gate pass-screen" role="main">
      <div className="pass">
        <div className="pass-top">
          <h1>{s.pass}:<br />{title || info.channel}</h1>
        </div>
        <div className="pass-tear" aria-hidden="true" />
        <div className="pass-who">
          <b>{s.join(name)}</b>
          {pv?.members != null && <span className="pass-count"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="currentColor" /><circle cx="16.5" cy="9" r="2.6" fill="currentColor" opacity=".7" /><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5zM14 19c.3-2 1.4-3.4 3-3.8 2.4.2 3.8 1.5 4 3.8z" fill="currentColor" /></svg>{s.learners(num(pv.members))}</span>}
        </div>
        <div className="pass-live">
          <p className="pass-live-title">{posts.length ? s.live : s.every}</p>
          <div className="pass-posts">
            {posts.length ? posts.map((p, i) => <Preview key={i} p={p} s={s} lang={lang} num={num} />)
              : s.samples.map(([big, kind]) => (
                <div key={big} className="pass-post"><div className="pass-post-art"><span className="jp" lang="ja">{big}</span></div>
                  <div className="pass-post-text"><small>{kind}</small></div></div>
              ))}
          </div>
        </div>
        <div className="pass-actions">
          {info.url && <button className="btn btn-coral" onClick={join}>{s.join(name)}</button>}
          <button className="btn" onClick={check} disabled={busy}>{busy ? '…' : s.joined}</button>
          {still && <p className="join-still" role="status">{s.still}</p>}
          <p className="pass-free">{s.free}</p>
        </div>
      </div>
    </div>
  )
}
