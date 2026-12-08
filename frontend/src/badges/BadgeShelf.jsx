// The Badges shelf on the Progress screen: paw points, Nap Days, and every badge
// by family. Locked ones are grey with how close you are; tap one for details.
import { Suspense, useEffect, useRef, useState } from 'react'
import { Medal3D, preload3D } from './BadgePopup'
import { useT } from '../i18n'
import BadgeArt, { Glyph } from './BadgeArt'
import { FAMILIES, FAMILY_NAMES, RANKS, badgeText } from './badges'

// "word_collector:3" means that badge at level 3 or higher
const split = n => { const [id, lv] = n.split(':'); return [id, Number(lv || 1)] }
const ownsNeed = (owned, n) => { const [id, lv] = split(n); return (owned[id]?.level || 0) >= lv }
function needName(n, lang, t, owned) {
  const [id, lv] = split(n)
  const hidden = owned && !owned[id]
  return badgeText(id, lang, hidden).name + (lv > 1 ? ` (${t('levelN', lv)})` : '')
}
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
  const when = own && new Date(own.at * 1000).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <div className="bp-backdrop" onClick={onClose}>
      <div className={`bp-card is-detail tier-${meta.tier}`} role="dialog" aria-modal="true" aria-labelledby="bd-title" onClick={e => e.stopPropagation()}>
        {meta.secret && !own ? <SecretArt size={120} /> : (
          <Suspense fallback={<BadgeArt id={id} tier={meta.tier} size={120} locked={!own} level={own?.level || 1} />}>
            <Medal3D id={id} tier={meta.tier} locked={!own} level={own?.level || 1} size={180} label={tx.name}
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
          <p className="bp-earned">{t('earnedOn', when)}{own.level > 1 ? ` · ${t('levelN', own.level)}` : ''}</p>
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
    </div>
  )
}

// A locked secret badge: a dark coin with a question mark, nothing that gives it away
function SecretArt({ size = 64 }) {
  return (
    <svg className="secret-art" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill="#2b2e45" stroke="#4a4f72" strokeWidth="5" strokeDasharray="6 5" />
      <text x="50" y="66" textAnchor="middle" fontSize="46" fontWeight="700" fill="#8d92c4" fontFamily="Fredoka Variable, sans-serif">?</text>
    </svg>
  )
}

function RankCard({ rank }) {
  const { t, lang, num } = useT()
  const name = id => RANKS[id]?.[lang] || id
  return (
    <div className={`rank-card rank-${rank.id}`}>
      <span className="rank-jp jp" lang="ja">{RANKS[rank.id]?.jp}</span>
      <div className="rank-text">
        <span className="muted">{t('rankLabel')}</span>
        <b>{name(rank.id)}</b>
        <span className="muted">{rank.next ? t('rankNext', name(rank.next.id), num(rank.next.at - rank.count)) : t('rankTop')}</span>
      </div>
    </div>
  )
}

function TrialCard({ trial, onStart }) {
  const { t } = useT()
  const state = trial.won ? 'won' : trial.tried_this_month ? 'tried' : trial.ready ? 'ready' : 'locked'
  const go = () => { if (window.confirm(t('trialConfirm'))) onStart(TRIAL_PRESET) }
  return (
    <div className={`trial-card is-${state}`}>
      <b>{t('trialTitle')}</b>
      <p>{t('trialRules')}</p>
      {state === 'ready' && onStart && <button className="btn" onClick={go}>{t('trialStart')}</button>}
      {state !== 'ready' && <p className="muted">{t({ won: 'trialWon', tried: 'trialTried', locked: 'trialLocked' }[state])}</p>}
    </div>
  )
}

export default function BadgeShelf({ data, onStartQuiz }) {
  const { t, lang, num } = useT()
  const [open, setOpen] = useState(null)
  const ids = Object.keys(data.catalog)
  useEffect(() => { preload3D() }, [])         // ready before a badge is tapped
  const earned = ids.filter(id => data.owned[id]).length

  return (
    <section className="shelf" aria-labelledby="shelf-title">
      <div className="shelf-head">
        <h2 id="shelf-title" className="group-title">{t('badgesTitle')}</h2>
        <span className="muted">{t('badgesCount', num(earned), num(ids.length))}</span>
      </div>
      <div className="wallet">
        <div className="wallet-item">
          <Glyph id="paw_points" size={34} />
          <div><b>{num(data.paw)}</b><span>{t('pawPoints')}</span></div>
        </div>
        <div className="wallet-item">
          <Glyph id="nap_day" size={34} />
          <div><b>{num(data.naps)}</b><span>{t('napDays')}</span></div>
        </div>
      </div>
      <p className="note">{t('walletHelp')}</p>
      {data.rank && <RankCard rank={data.rank} />}

      {FAMILIES.map(fam => {
        const list = ids.filter(id => data.catalog[id].family === fam)
        if (!list.length) return null
        const found = list.filter(id => data.owned[id]).length
        return (
          <div key={fam} className={`shelf-family fam-${fam}`}>
            <h3 className="mini-title">{FAMILY_NAMES[lang][fam]}
              {fam === 'secret' && <span className="muted fam-count"> {t('secretCount', num(found), num(list.length))}</span>}
            </h3>
            {fam === 'secret' && <p className="note">{t('secretHelp')}</p>}
            <div className="shelf-grid">
              {list.map(id => {
                const own = data.owned[id]
                const prog = data.progress[id]
                const hidden = data.catalog[id].secret && !own
                const tx = badgeText(id, lang, hidden)
                return (
                  <button key={id} className={`shelf-badge ${own ? 'is-own' : 'is-locked'}`} onClick={() => setOpen(id)}
                    aria-label={`${tx.name}${own ? '' : `, ${t('notYet')}`}`}>
                    {hidden ? <SecretArt /> : <BadgeArt id={id} tier={data.catalog[id].tier} size={64} locked={!own} level={own?.level || 1} />}
                    <span className="shelf-name">{tx.name}</span>
                    {!own && !hidden && prog && prog.goal > 1 && prog.value > 0 && (
                      <span className="shelf-bar" aria-hidden="true"><span style={{ width: `${(prog.value / prog.goal) * 100}%` }} /></span>
                    )}
                  </button>
                )
              })}
            </div>
            {fam === 'legend' && data.trial && <TrialCard trial={data.trial} onStart={onStartQuiz} />}
          </div>
        )
      })}
      {open && <Detail id={open} data={data} onClose={() => setOpen(null)} />}
    </section>
  )
}
