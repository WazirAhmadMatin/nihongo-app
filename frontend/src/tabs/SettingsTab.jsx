import { useState, useEffect, useRef } from 'react'
import { api } from '../api'
import { LEVELS, useOpenLevels } from '../levels'
import LevelPath from '../badges/LevelPath'
import { useT, LANGS, inputDir, localDay } from '../i18n'
import { Art } from '../art'
import { Switch, LevelChips, CountDial } from '../quiz/controls'
import Icon from '../Icon'
import { LS } from '../home/strings'
import { navigate } from '../hooks/useTelegram'
import Loading from '../Loading'
import LoadError from '../LoadError'

const PER_DAY = [0, 5, 10, 15, 20, 30, 50]
const reviewsADay = n => Math.min(100, Math.max(25, 10 + 3 * Number(n || 0)))      // as deck.day_size on the server

// Settings save themselves: each change goes to the server at once (the display name when you
// leave its box), and a small "Saved" note shows that it did. The same touch controls as the quiz.
export default function SettingsTab({ onSaved }) {
  const [u,      setU]      = useState(null)
  const [saved,  setSaved]  = useState(0)             // goes up after each save: the "Saved" note shows
  const [lockedTap, setLockedTap] = useState(null)    // a locked level tapped: how to open it
  const [err,    setErr]    = useState(null)
  const { t, num, lang, setLang, serverMsg } = useT()
  const open = useOpenLevels()
  const lastName = useRef(null)

  const load = () => {
    setErr(null)
    api.meQuiet().then(d => { setU(d.user); lastName.current = d.user.public_name || '' }).catch(e => setErr(e.message))
  }
  useEffect(load, [])
  useEffect(() => {                                   // the note fades after a moment
    if (!saved) return
    const id = setTimeout(() => setSaved(0), 1600)
    return () => clearTimeout(id)
  }, [saved])

  async function save(next) {
    try {
      const { level, new_per_day, public_name, exam_date, romaji } = next
      await api.saveSettings({ level, new_per_day: Number(new_per_day), romaji: !!romaji,
                               public_name: public_name || null, exam_date: exam_date || null })
      setSaved(n => n + 1)
      onSaved?.()
    } catch (e) { alert(serverMsg(e.message)) }
  }
  // change one setting and save it now
  const set = (k, v) => setU(p => { const next = { ...p, [k]: v }; save(next); return next })
  const saveName = () => {
    if ((u.public_name || '') === lastName.current) return
    lastName.current = u.public_name || ''
    save(u)
  }

  if (err) return <LoadError message={err} say={m => t('settingsFailed', m)} onRetry={load} />
  if (!u)  return <Loading className="empty" text={t('loading')} />

  // the open levels and the next locked one (tap it to see how it opens), as in the quiz's options
  const nextLocked = LEVELS.filter(Boolean).find(l => !open.includes(l))
  const levels = LEVELS.filter(l => l && (open.includes(l) || l === nextLocked))
  const perDay = PER_DAY.includes(Number(u.new_per_day)) ? PER_DAY : [...PER_DAY, Number(u.new_per_day)].sort((a, b) => a - b)
  return (
    <div className="screen settings">
      {saved > 0 && <div className="heart-toast" role="status" key={saved}>✓ {t('saved')}</div>}

      <h2 className="group-title">{lang === 'fa' ? 'زبان / Language' : 'Language / زبان'}</h2>
      <Switch options={Object.keys(LANGS)} value={lang} onChange={setLang} label={l => LANGS[l]} ariaLabel={t('language')} />
      <p className="note">{t('langNote')}</p>

      <h2 className="group-title">{t('myLevel')}</h2>
      <LevelChips levels={levels} value={u.level} ariaLabel={t('myLevel')} isLocked={l => !open.includes(l)}
        onPick={l => { setLockedTap(null); set('level', l) }} onLocked={l => setLockedTap(l)}
        label={(l, locked) => <>{locked && <Art id="icon_lock" size={16} />}{l}</>} />
      {lockedTap ? <LevelPath compact level={lockedTap} /> : <p className="note">{t('myLevelSub')}</p>}

      <h2 className="group-title">{t('perDay')}</h2>
      <CountDial values={perDay} value={Number(u.new_per_day)} onChange={n => set('new_per_day', n)} label={num}
        ariaLabel={t('perDay')} less={t('fewer')} more={t('more')} unit={t('aDay')} />
      <p className="note">{t('perDayNote', num(reviewsADay(u.new_per_day)))}</p>

      <div className="group settings-rows">
        <label className="row">
          <div className="row-main"><div className="row-title">{t('romajiSetting')}</div><div className="row-sub">{t('romajiSettingSub')}</div></div>
          <input type="checkbox" className="switch" checked={!!u.romaji} onChange={e => set('romaji', e.target.checked)} />
        </label>
        <label className="row">
          <div className="row-main"><div className="row-title">{t('examDate')}</div>
            {/* the phone's date box is Gregorian: say the same day in the Persian calendar */}
            {lang === 'fa' && u.exam_date && <div className="row-sub">{localDay(u.exam_date, lang)}</div>}</div>
          <input type="date" value={u.exam_date || ''} onChange={e => set('exam_date', e.target.value)} />
        </label>
        <label className="row">
          <div className="row-main"><div className="row-title">{t('displayName')}</div><div className="row-sub">{t('rankingNote')}</div></div>
          <input type="text" maxLength={24} placeholder={t('hidden')} dir={inputDir(u.public_name)} value={u.public_name || ''}
            onChange={e => setU(p => ({ ...p, public_name: e.target.value }))} onBlur={saveName}
            onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} enterKeyHint="done" />
        </label>
        <button type="button" className="row" onClick={() => navigate('kana')}>
          <div className="row-main"><div className="row-title">{LS[lang].kana}</div><div className="row-sub">{t('kanaAgain')}</div></div>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
      </div>

    </div>
  )
}
