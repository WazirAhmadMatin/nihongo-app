import { useState, useEffect, useRef } from 'react'
import { api } from '../api'
import { LEVELS, useOpenLevels } from '../levels'
import LevelPath from '../badges/LevelPath'
import { useT, LANGS, inputDir, localDay } from '../i18n'
import Icon from '../Icon'
import { Art } from '../art'
import { Switch, LevelChips, CountDial } from '../quiz/controls'
import Loading from '../Loading'

const PER_DAY = [0, 5, 10, 15, 20, 30, 50]

// Settings save themselves: each change goes to the server at once (the display name when you
// leave its box), and a small "Saved" note shows that it did. The same touch controls as the quiz.
export default function SettingsTab({ onSaved }) {
  const [u,      setU]      = useState(null)
  const [saved,  setSaved]  = useState(0)             // goes up after each save: the "Saved" note shows
  const [lockedTap, setLockedTap] = useState(null)    // a locked level tapped: how to open it
  const [words,  setWords]  = useState([])
  const [form,   setForm]   = useState({ word: '', reading: '', meaning: '' })
  const [err,    setErr]    = useState(null)
  const { t, num, lang, setLang, serverMsg } = useT()
  const open = useOpenLevels()
  const lastName = useRef(null)

  useEffect(() => {
    api.me().then(d => { setU(d.user); lastName.current = d.user.public_name || '' }).catch(e => setErr(serverMsg(e.message)))
    api.myWords().then(d => setWords(d.words)).catch(() => {})
  }, [])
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

  async function addWord(e) {
    e.preventDefault()
    try {
      const w = await api.addMyWord(form.word, form.reading, form.meaning)
      setWords(ws => [...ws, w])
      setForm({ word: '', reading: '', meaning: '' })
    } catch (e) { alert(serverMsg(e.message)) }
  }

  function delWord(w) {
    if (!confirm(t('delConfirm', w.kanji))) return
    // remove it from the list now; put it back where it was if the delete fails
    const before = words
    setWords(ws => ws.filter(x => x.id !== w.id))
    api.delMyWord(w.id).catch(e => {
      setWords(ws => before.filter(x => x.id === w.id || ws.some(y => y.id === x.id)))
      alert(serverMsg(e.message))
    })
  }

  if (err) return <div className="empty">{t('settingsFailed', err)}</div>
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
      </div>

      <h2 className="group-title" style={{ marginTop: 28 }}>{t('myWords')}</h2>
      {words.length > 0 && (
        <div className="group" style={{ marginBottom: 12 }}>
          {words.map(w => (
            <div className="row" key={w.id}>
              <bdi className="jp" style={{ fontSize: 19, fontWeight: 600 }}>{w.kanji}</bdi>
              <div className="row-main"><div className="row-sub" style={{ marginTop: 0 }}>{w.reading && <bdi className="jp">{w.reading}</bdi>}{w.reading ? ': ' : ''}<bdi>{w.english}</bdi></div></div>
              <button className="btn-text btn-danger" onClick={() => delWord(w)}>{t('del')}</button>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={addWord} className="group">
        <label className="row"><div className="row-main"><div className="row-title">{t('word')}</div></div>
          <input type="text" placeholder="猫舌" value={form.word} required className="jp"
            onChange={e => setForm(f => ({ ...f, word: e.target.value }))} /></label>
        <label className="row"><div className="row-main"><div className="row-title">{t('reading')}</div></div>
          <input type="text" placeholder="ねこじた" value={form.reading} className="jp"
            onChange={e => setForm(f => ({ ...f, reading: e.target.value }))} /></label>
        <label className="row"><div className="row-main"><div className="row-title">{t('meaning')}</div></div>
          <input type="text" placeholder={t('meaningPh')} dir={inputDir(form.meaning)} value={form.meaning} required
            onChange={e => setForm(f => ({ ...f, meaning: e.target.value }))} /></label>
        <button className="row" type="submit"><Icon name="plus" style={{ color: 'var(--link)' }} /><div className="row-main"><div className="row-title" style={{ color: 'var(--link)', fontWeight: 600 }}>{t('addWord')}</div></div></button>
      </form>
      <p className="note">{t('myWordsNote')}</p>
    </div>
  )
}
