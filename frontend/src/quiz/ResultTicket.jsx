// The top of the quiz results: a shareable ticket with a medal, the score, hearts and paw
// points, a "Share result to Telegram" button, and this week's real rank (GET /leaderboard).
import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { api } from '../api'
import Lottie from '../Lottie'

const RS = {
  en: {
    done: 'Quiz complete!', score: 'Right', hearts: 'Hearts left', paw: 'Paw points',
    share: 'Share result to Telegram', rank: (r, n) => `Weekly rank: #${r} · ${n} answers`, you: 'You', pc: '%',
    hidden: 'Pick a public name in Settings to appear on the weekly board.', perfect: 'Perfect score!', great: 'One step closer to mastery!',
    good: 'Nice work!', low: 'Keep practising: these words come back soon.',
  },
  fa: {
    done: 'آزمونک تمام شد!', score: 'پاسخ درست', hearts: 'قلب‌های باقی‌مانده', paw: 'امتیاز پنجه',
    share: 'فرستادن نتیجه به تلگرام', rank: (r, n) => `رتبهٔ ${r} این هفته · ${n} پاسخ`, you: 'شما', pc: '٪',
    hidden: 'برای دیده شدن در رتبه‌بندی این هفته، در تنظیمات یک نام عمومی انتخاب کنید.', perfect: 'امتیاز کامل!', great: 'یک قدم به تسلط نزدیک‌تر!',
    good: 'آفرین!', low: 'تمرین را ادامه دهید؛ این واژه‌ها به‌زودی دوباره می‌آیند.',
  },
}

// Gold medal on teal ribbons, with the quiz's level on it (our own drawing)
export function Medal({ label = '★', size = 128 }) {
  return (
    <svg className="medal" viewBox="0 0 120 140" width={size} height={size * 140 / 120} aria-hidden="true">
      <defs>
        <radialGradient id="medal-gold" cx=".38" cy=".32" r=".75">
          <stop offset="0" stopColor="#fff3b0" /><stop offset=".45" stopColor="#ffd23f" /><stop offset="1" stopColor="#d99a00" />
        </radialGradient>
      </defs>
      <path d="M38 78 L22 132 L40 122 L50 138 L62 88 Z" fill="#17a493" /><path d="M82 78 L98 132 L80 122 L70 138 L58 88 Z" fill="#2dd4bf" />
      <g transform="translate(60 60)">
        {Array.from({ length: 16 }, (_, i) => <path key={i} d="M0 -50 L7 -40 L-7 -40 Z" fill="#e8b10a" transform={`rotate(${i * 22.5})`} />)}
        <circle r="42" fill="url(#medal-gold)" stroke="#c98a0b" strokeWidth="3" />
        <circle r="33" fill="none" stroke="#fff3c4" strokeWidth="2" opacity=".7" />
        <text y="11" textAnchor="middle" className="medal-text">{label}</text>
      </g>
    </svg>
  )
}

export default function ResultTicket({ s, hearts, paw, level, onShare }) {
  const { lang, num } = useT()
  const r = RS[lang]
  const [board, setBoard] = useState(null)
  useEffect(() => { api.leaderboard().then(setBoard).catch(() => {}) }, [])
  const win = s.pct >= 60
  const line = s.pct === 100 ? r.perfect : s.pct >= 80 ? r.great : win ? r.good : r.low
  const me = board?.me
  const faces = (board?.board || []).filter(x => !x.me).slice(0, 3)

  return (
    <>
      <section className={`ticket rv-pop ${win ? 'is-win' : ''}`} style={{ '--d': '.15s' }}>
        <h2 className="ticket-title">{r.done} {win ? '🎉' : ''}</h2>
        <div className="ticket-medal">
          {win ? <Medal label={level || '★'} /> : <span className="ticket-pct-big">{num(s.pct)}{r.pc}</span>}
          {win && <Lottie name="burst" size={240} className="ticket-fx" />}
        </div>
        <div className="ticket-stats">
          {/* the big number is the percent; here the plain count, and hearts with a heart so they never read as a score */}
          <div><b>{num(s.correct)}/{num(s.total)}</b><small>{r.score}</small></div>
          {hearts && <div><b>❤️ {num(hearts.hearts)}</b><small>{r.hearts}</small></div>}
          <div><b>{paw?.points ? `+${num(paw.points)}` : num(0)}</b><small>{r.paw}</small></div>
        </div>
        <p className="ticket-line">{line}</p>
        {win && <button className="btn ticket-share" onClick={onShare}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 20.5 4l-3 16-5.5-4-3 3v-4.5l8-7.5-10 6z" fill="currentColor" /></svg>{r.share}
        </button>}
      </section>
      {me && (board?.board || []).length >= 3 && (       // a rank only means something with others on the board
        <section className="wk-rank rv" style={{ '--d': '.5s' }}>
          <b>{r.rank(num(me.rank), num(me.week))}</b>
          <div className="wk-faces">
            {faces.map(x => <span key={x.rank} className="wk-face" title={x.name}>{(x.name || '?').slice(0, 1).toUpperCase()}</span>)}
            <span className="wk-face is-me">{r.you.slice(0, 1)}</span>
            <span className="wk-you">{r.you}{paw?.points ? ` (+${num(paw.points)})` : ''}</span>
          </div>
          {!me.public && <small className="wk-hint">{r.hidden}</small>}
        </section>
      )}
    </>
  )
}
