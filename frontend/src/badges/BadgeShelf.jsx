// The Badges room on the Progress screen: your rank and wallet, the badges you're
// closest to, one collection at a time (tabs), and the Maneki Legend at the end.
// Tap any badge for details.
import { createPortal } from 'react-dom'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Medal3D, preload3D, coinSize, showBadges } from './BadgePopup'
import { useT } from '../i18n'
import BadgeArt, { Glyph } from './BadgeArt'
import { FAMILIES, FAMILY_NAMES, RANKS, badgeText } from './badges'
import { Art } from '../art'
import { useOpenLevels, LevelTag } from '../levels'
import { FAMILY_RIBBON, BADGE_FAMILY } from './frames'
import { useBack, askConfirm } from '../hooks/useTelegram'

// "word_collector:3" means that badge at level 3 or higher
const split = n => { const [id, lv] = n.split(':'); return [id, Number(lv || 1)] }
const ownsNeed = (owned, n) => { const [id, lv] = split(n); return (owned[id]?.level || 0) >= lv }
function needName(n, lang, t, owned) {
  const [id, lv] = split(n)
  const hidden = owned && !owned[id] && SECRETISH(id)
  return (hidden ? '???' : badgeText(id, lang).name) + (lv > 1 ? ` (${t('levelN', lv)})` : '')
}
// secret badges and the combos made of them: their names stay hidden until earned
const SECRET_COMBOS = ['trickster_cat', 'night_king', 'lucky_charm']
const SECRETISH = id => BADGE_FAMILY[id] === 'secret' || SECRET_COMBOS.includes(id)
const TRIAL_PRESET = { mode: 'meaning', level: 'N1', topic: null, missed: false, count: 100, retry: false, timeLimit: 5, trial: true }

function Detail({ id, data, onClose }) {
  const { t, lang, num } = useT()
  const close = useRef(null)
  const meta = data.catalog[id]
  const own = data.owned[id]
  const prog = data.progress[id]
  const tx = badgeText(id, lang, meta.secret && !own)
  // the Legend's list comes with the Final Trial's state
  const needs = id === 'maneki_legend' && data.trial ? data.trial.missing : meta.needs
  const missing = needs.filter(n => !ownsNeed(data.owned, n))
  useEffect(() => {
    close.current?.focus()
    const onKey = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useBack(onClose)                  // Telegram's back closes the badge, not Progress
  const when = own && new Date(own.at * 1000).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return createPortal(   // on <body>: the screen's slide-in would put it under the tab bar
    <div className="bp-backdrop" onClick={onClose}>
      <div className={`bp-card is-detail tier-${meta.tier}`} role="dialog" aria-modal="true" aria-labelledby="bd-title" onClick={e => e.stopPropagation()}>
        {meta.secret && !own ? <SecretArt size={120} /> : (
          <Suspense fallback={<BadgeArt id={id} tier={meta.tier} size={120} locked={!own} level={own?.level || 1} />}>
            <Medal3D id={id} tier={meta.tier} locked={!own} level={own?.level || 1} size={Math.min(180, coinSize())} label={tx.name}
              fallback={<BadgeArt id={id} tier={meta.tier} size={120} locked={!own} level={own?.level || 1} />} />
          </Suspense>
        )}
        {own && <p className="bd-tip">{t('spinTip')}</p>}
        <h2 id="bd-title" className="bp-title">{tx.name}</h2>
        <p className="bp-jp jp" lang="ja">{tx.jp}</p>
        <p className="bp-body">{tx.hint}</p>
        {own && prog && prog.goal > 1 && prog.value < prog.goal && own.level > 0 && (
          <div className="bd-prog">
            <div className="bar"><span style={{ width: `${(prog.value / prog.goal) * 100}%` }} /></div>
            <span>{t('levelN', own.level + 1)}: {t('progressOf', num(prog.value), num(prog.goal))}</span>
          </div>
        )}
        {own ? (
          <>
            <p className="bp-earned">{t('earnedOn', when)}{own.level > 1 ? ` · ${t('levelN', own.level)}` : ''}</p>
            <button className="btn-plain bd-replay" onClick={() => { onClose(); showBadges([{ id, level: own.level || 1 }], 250, true) }}>
              {t('watchAgain')}
            </button>
          </>
        ) : (
          <>
            {!meta.secret && prog && prog.goal > 1 && (
              <div className="bd-prog">
                <div className="bar"><span style={{ width: `${(prog.value / prog.goal) * 100}%` }} /></div>
                <span>{t('progressOf', num(prog.value), num(prog.goal))}</span>
              </div>
            )}
            {missing.length > 0 && <p className="bd-needs">{t('needsFirst', missing.map(n => needName(n, lang, t, data.owned)).join(lang === 'fa' ? '، ' : ', '))}</p>}
          </>
        )}
        <button ref={close} className="btn-plain" onClick={onClose}>{t('close')}</button>
      </div>
    </div>,
    document.body,
  )
}

// A locked secret badge: a dark coin with a question mark, nothing that gives it away
function SecretArt({ size = 64 }) {
  return (
    <svg className="secret-art" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="#262c34" stroke="#46505b" strokeWidth="5" strokeDasharray="6 5" />
      <text x="50" y="66" textAnchor="middle" fontSize="46" fontWeight="700" fill="#8d98a5" fontFamily="Fredoka Variable, sans-serif">?</text>
    </svg>
  )
}

// badges needed for each rank (backend RANKS)
const RANK_AT = { kitten: 0, street_cat: 3, house_cat: 10, ninja: 20, shogun: 35 }
const LADDER = Object.keys(RANK_AT)
const pct = (v, g) => `${Math.max(0, Math.min(100, (v / g) * 100))}%`

// Rank stamp, the bar to the next rank, and the wallet in one card
function RankHero({ data, earned, total }) {
  const { t, lang, num } = useT()
  const [help, setHelp] = useState(false)
  const rank = data.rank || { id: 'kitten', count: earned, next: null }
  const name = id => RANKS[id]?.[lang] || id
  const from = RANK_AT[rank.id] ?? 0
  const step = LADDER.indexOf(rank.id)
  return (
    <div className={`room-hero rank-${rank.id}`}>
      <div className="room-rank">
        <span className="rank-portrait" aria-hidden="true">
          <Art id={`rank_${rank.id}`} size={84} />
          <span className="rank-seal jp" lang="ja">{RANKS[rank.id]?.jp}</span>
        </span>
        <div className="rank-text">
          <span className="room-kicker">{t('rankLabel')}</span>
          <b>{name(rank.id)}</b>
          {rank.next ? (
            <>
              <span className="room-bar" aria-hidden="true"><span style={{ width: pct(rank.count - from, rank.next.at - from) }} /></span>
              <span className="room-sub">{t('rankNext', name(rank.next.id), num(rank.next.at - rank.count))}</span>
            </>
          ) : <span className="room-sub">{t('rankTop')}</span>}
        </div>
      </div>
      {step >= 0 && (
        <ol className="rank-ladder" aria-label={t('rankLabel')}>
          {LADDER.map((r, i) => (
            <li key={r} className={i < step ? 'is-past' : i === step ? 'is-now' : ''} title={name(r)}>
              <Art id={`rank_${r}`} size={34} className="ladder-art" />
              <span className="jp" lang="ja">{RANKS[r].jp}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="room-stats">
        <div><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M8 2h5l2 8h-5zM20 2h-5l-2 8h5z" fill="#2dd4bf" stroke="#1d2a33" strokeWidth="1.4" strokeLinejoin="round" /><circle cx="14" cy="18" r="8" fill="#f5c84c" stroke="#1d2a33" strokeWidth="1.6" /><path d="M14 13.5l1.3 2.7 3 .4-2.2 2 .6 3-2.7-1.5-2.7 1.5.6-3-2.2-2 3-.4z" fill="#fff6d6" /></svg><b>{num(earned)}<small>/{num(total)}</small></b><span>{t('badgesTitle')}</span></div>
        <div><Glyph id="paw_points" size={28} /><b>{num(data.paw)}</b><span>{t('pawPoints')}</span></div>
        <div><Glyph id="nap_icon" size={28} /><b>{num(data.naps)}</b><span>{t('napDays')}</span></div>
      </div>
      <button className="room-help" aria-expanded={help} onClick={() => setHelp(h => !h)}>{t('walletHow')}</button>
      {help && <p className="room-help-text">{t('walletHelp')}</p>}
    </div>
  )
}

// One badge in a grid
function Tile({ id, data, onOpen, size = 64 }) {
  const { t, lang } = useT()
  const meta = data.catalog[id]
  const own = data.owned[id]
  const prog = data.progress[id]
  const hidden = meta.secret && !own
  const tx = badgeText(id, lang, hidden)
  const showBar = !own && !hidden && prog && prog.goal > 1 && prog.value > 0
  return (
    <button className={`tile-badge ${own ? 'is-own' : 'is-locked'} ${hidden ? 'is-secret' : ''}`} onClick={() => onOpen(id)}
      aria-label={`${tx.name}${own ? '' : `, ${t('notYet')}`}`}>
      {hidden ? <SecretArt size={size * .8} /> : <BadgeArt id={id} tier={meta.tier} size={size} locked={!own} level={own?.level || 1} />}
      <span className="tile-name">{tx.name}</span>
      <span className="tile-bar" aria-hidden="true">{showBar && <span style={{ width: pct(prog.value, prog.goal) }} />}</span>
    </button>
  )
}

// The few badges you're closest to: started, not earned, their needs met
function AlmostThere({ data, ids, onOpen }) {
  const { t, lang, num } = useT()
  const near = ids
    .filter(id => !data.owned[id] && !data.catalog[id].secret && id !== 'maneki_legend')
    .filter(id => data.catalog[id].needs.every(n => ownsNeed(data.owned, n)))
    .map(id => ({ id, p: data.progress[id] }))
    .filter(x => x.p && x.p.goal > 1 && x.p.value > 0 && x.p.value < x.p.goal)
    .sort((a, b) => b.p.value / b.p.goal - a.p.value / a.p.goal)
    .slice(0, 3)
  if (!near.length) return null
  return (
    <section className="room-near">
      <h3 className="room-title">{t('almostThere')}</h3>
      <div className="near-list">
        {near.map(({ id, p }) => (
          <button key={id} className="near-card" onClick={() => onOpen(id)}>
            <BadgeArt id={id} tier={data.catalog[id].tier} size={52} locked level={1} />
            <span className="near-text">
              <b>{badgeText(id, lang).name}</b>
              <span className="room-bar" aria-hidden="true"><span style={{ width: pct(p.value, p.goal) }} /></span>
              <span className="room-sub">{t('progressOf', num(p.value), num(p.goal))}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

function LegendCard({ data, onOpen, onStart }) {
  const { t, lang, num } = useT()
  const tr = data.trial
  if (!tr || !data.catalog.maneki_legend) return null
  const own = data.owned.maneki_legend
  const have = (tr.need || tr.missing.length) - tr.missing.length
  const state = tr.won || own ? 'won' : tr.tried_this_month ? 'tried' : tr.ready ? 'ready' : 'locked'
  const go = () => askConfirm(t('trialConfirm'), () => onStart(TRIAL_PRESET))
  return (
    <section className={`legend-card is-${state}`} aria-labelledby="legend-title">
      <button className="legend-art" onClick={() => onOpen('maneki_legend')} aria-label={badgeText('maneki_legend', lang).name}>
        <BadgeArt id="maneki_legend" tier="sakura" size={88} locked={!own} level={1} />
      </button>
      <div className="legend-text">
        <span className="room-kicker">{FAMILY_NAMES[lang].legend}</span>
        <h3 id="legend-title">{badgeText('maneki_legend', lang).name}</h3>
        <p>{t('trialRules')}</p>
        {state === 'locked' && tr.need > 0 && (
          <>
            <span className="room-bar is-gold" aria-hidden="true"><span style={{ width: pct(have, tr.need) }} /></span>
            <span className="room-sub">{t('legendReady', num(have), num(tr.need))}</span>
          </>
        )}
        {state === 'ready' && onStart && <button className="btn" onClick={go}>{t('trialStart')}</button>}
        {state === 'tried' && <span className="room-sub">{t('trialTried')}</span>}
        {state === 'won' && <span className="room-sub">{t('trialWon')}</span>}
      </div>
    </section>
  )
}

// Level path: the four medals of each level together, N5 first; levels not open yet folded away
function PathGroups({ data, onOpen }) {
  const { t, num } = useT()
  const open = useOpenLevels()
  return (
    <div className="path-groups">
      {['N5', 'N4', 'N3', 'N2', 'N1'].map(lv => {
        const ids = [`${lv.toLowerCase()}_words`, `${lv.toLowerCase()}_ace`, `${lv.toLowerCase()}_allround`, `grad_${lv.toLowerCase()}`]
          .filter(id => data.catalog[id])
        const got = ids.filter(id => data.owned[id]).length
        const isOpen = open.includes(lv)
        return (
          <section key={lv} className={`path-group ${isOpen ? '' : 'is-locked'}`}>
            <header>
              <LevelTag level={lv} />
              <span>{isOpen ? t('badgesCount', num(got), num(ids.length)) : t('lockedLevel')}</span>
            </header>
            {isOpen && (
              <div className="room-grid is-four">
                {ids.map(id => <Tile key={id} id={id} data={data} onOpen={onOpen} size={56} />)}
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}

const TAB_KEY = 'badgeTab'
export default function BadgeShelf({ data, onStartQuiz }) {
  const { t, lang, num } = useT()
  const [open, setOpen] = useState(null)
  const ids = Object.keys(data.catalog)
  const fams = FAMILIES.filter(f => f !== 'legend' && ids.some(id => data.catalog[id].family === f))
  const [tab, setTab] = useState(() => {
    try { const v = localStorage.getItem(TAB_KEY); if (fams.includes(v)) return v } catch { /* storage off */ }
    return fams[0]
  })
  const pick = f => { setTab(f); try { localStorage.setItem(TAB_KEY, f) } catch { /* storage off */ } }
  const tabsRef = useRef(null)
  useEffect(() => { preload3D() }, [])         // ready before a badge is tapped
  useEffect(() => {                            // keep the chosen tab in view
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [tab])
  const earned = ids.filter(id => data.owned[id]).length
  const list = ids.filter(id => data.catalog[id].family === tab)
  const got = list.filter(id => data.owned[id]).length
  const color = (FAMILY_RIBBON[tab] || ['#12a594'])[0]
  // earned first, then the ones you're working on, then the rest (catalog order inside each)
  const score = id => data.owned[id] ? 0 : (data.progress[id]?.value > 0 ? 1 : 2)
  const sorted = [...list].sort((a, b) => score(a) - score(b))

  const onKey = e => {
    const i = fams.indexOf(tab), dir = (e.key === 'ArrowRight') !== (lang === 'fa') ? 1 : -1
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const next = fams[(i + dir + fams.length) % fams.length]
    pick(next); tabsRef.current?.querySelector(`#tab-${next}`)?.focus()
  }

  return (
    <section className="shelf room" aria-labelledby="shelf-title">
      <h2 id="shelf-title" className="group-title">{t('badgesTitle')}</h2>
      <RankHero data={data} earned={earned} total={ids.length} />
      <AlmostThere data={data} ids={ids} onOpen={setOpen} />

      <h3 className="room-title">{t('collections')}</h3>
      <div className="room-tabs" role="tablist" aria-label={t('collections')} ref={tabsRef} onKeyDown={onKey}>
        {fams.map(f => {
          const fl = ids.filter(id => data.catalog[id].family === f)
          const n = fl.filter(id => data.owned[id]).length
          return (
            <button key={f} id={`tab-${f}`} role="tab" aria-selected={f === tab} aria-controls="room-panel" tabIndex={f === tab ? 0 : -1}
              className="room-tab" style={{ '--fam': (FAMILY_RIBBON[f] || ['#12a594'])[0] }} onClick={() => pick(f)}>
              <span className="tab-dot" aria-hidden="true" />{FAMILY_NAMES[lang][f]}
              <span className="tab-count">{f === 'secret' ? num(n) : `${num(n)}/${num(fl.length)}`}</span>
            </button>
          )
        })}
      </div>

      <div id="room-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className={`room-panel fam-${tab}`} style={{ '--fam': color }}>
        <div className="panel-head">
          <b>{FAMILY_NAMES[lang][tab]}</b>
          <span>{tab === 'secret' ? t('secretCount', num(got)) : t('badgesCount', num(got), num(list.length))}</span>
        </div>
        {tab !== 'secret' && <span className="room-bar is-fam" aria-hidden="true"><span style={{ width: pct(got, list.length) }} /></span>}
        {tab === 'secret' && <p className="panel-note">{t('secretHelp')}</p>}
        {tab === 'path' ? <PathGroups data={data} onOpen={setOpen} /> : (
          <div className="room-grid">
            {sorted.map(id => <Tile key={id} id={id} data={data} onOpen={setOpen} />)}
          </div>
        )}
      </div>

      <LegendCard data={data} onOpen={setOpen} onStart={onStartQuiz} />
      {open && <Detail id={open} data={data} onClose={() => setOpen(null)} />}
    </section>
  )
}
