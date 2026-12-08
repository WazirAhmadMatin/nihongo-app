// The Badges shelf on the Progress screen: paw points, Nap Days, and every badge
// by family. Locked ones are grey with how close you are; tap one for details.
import { Suspense, useEffect, useRef, useState } from 'react'
import { Medal3D, preload3D } from './BadgePopup'
import { useT } from '../i18n'
import BadgeArt, { Glyph } from './BadgeArt'
import { FAMILIES, FAMILY_NAMES, badgeText } from './badges'

function Detail({ id, data, onClose }) {
  const { t, lang, num } = useT()
  const close = useRef(null)
  const meta = data.catalog[id]
  const own = data.owned[id]
  const prog = data.progress[id]
  const tx = badgeText(id, lang)
  const missing = meta.needs.filter(n => !data.owned[n])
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
        <Suspense fallback={<BadgeArt id={id} tier={meta.tier} size={120} locked={!own} level={own?.level || 1} />}>
          <Medal3D id={id} tier={meta.tier} locked={!own} level={own?.level || 1} size={180} label={tx.name}
            fallback={<BadgeArt id={id} tier={meta.tier} size={120} locked={!own} level={own?.level || 1} />} />
        </Suspense>
        {own && <p className="bd-tip">{t('spinTip')}</p>}
        <h2 id="bd-title" className="bp-title">{tx.name}</h2>
        <p className="bp-jp jp" lang="ja">{tx.jp}</p>
        <p className="bp-body">{tx.hint}</p>
        {own ? (
          <p className="bp-earned">{t('earnedOn', when)}{own.level > 1 ? ` · ${t('levelN', own.level)}` : ''}</p>
        ) : (
          <>
            {prog && prog.goal > 1 && (
              <div className="bd-prog">
                <div className="bar"><span style={{ width: `${(prog.value / prog.goal) * 100}%` }} /></div>
                <span>{t('progressOf', num(prog.value), num(prog.goal))}</span>
              </div>
            )}
            {missing.length > 0 && <p className="bd-needs">{t('needsFirst', missing.map(n => badgeText(n, lang).name).join(lang === 'fa' ? '، ' : ', '))}</p>}
          </>
        )}
        <button ref={close} className="btn-plain" onClick={onClose}>{t('close')}</button>
      </div>
    </div>
  )
}

export default function BadgeShelf({ data }) {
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

      {FAMILIES.map(fam => {
        const list = ids.filter(id => data.catalog[id].family === fam)
        return (
          <div key={fam} className="shelf-family">
            <h3 className="mini-title">{FAMILY_NAMES[lang][fam]}</h3>
            <div className="shelf-grid">
              {list.map(id => {
                const own = data.owned[id]
                const prog = data.progress[id]
                const tx = badgeText(id, lang)
                return (
                  <button key={id} className={`shelf-badge ${own ? 'is-own' : 'is-locked'}`} onClick={() => setOpen(id)}
                    aria-label={`${tx.name}${own ? '' : `, ${t('notYet')}`}`}>
                    <BadgeArt id={id} tier={data.catalog[id].tier} size={64} locked={!own} level={own?.level || 1} />
                    <span className="shelf-name">{tx.name}</span>
                    {!own && prog && prog.goal > 1 && prog.value > 0 && (
                      <span className="shelf-bar" aria-hidden="true"><span style={{ width: `${(prog.value / prog.goal) * 100}%` }} /></span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
      {open && <Detail id={open} data={data} onClose={() => setOpen(null)} />}
    </section>
  )
}
