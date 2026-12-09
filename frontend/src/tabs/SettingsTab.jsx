import { useState, useEffect } from 'react'
import { api } from '../api'
import { LEVELS, Seg, useOpenLevels } from '../levels'
import LevelPath from '../badges/LevelPath'
import { useT, LANGS } from '../i18n'
import Icon from '../Icon'
import { Art } from '../art'

export default function SettingsTab({ onSaved }) {
  const [u,      setU]      = useState(null)
  const [saving, setSaving] = useState(false)
  const [saved,  setSaved]  = useState(false)
  const [words,  setWords]  = useState([])
  const [form,   setForm]   = useState({ word: '', reading: '', meaning: '' })
  const [err,    setErr]    = useState(null)
  const { t, num, lang, setLang, serverMsg } = useT()
  const open = useOpenLevels()

  useEffect(() => {
    api.me().then(d => setU(d.user)).catch(e => setErr(serverMsg(e.message)))
    api.myWords().then(d => setWords(d.words)).catch(() => {})
  }, [])

  const set = (k, v) => { setU(p => ({ ...p, [k]: v })); setSaved(false) }

  async function save() {
    setSaving(true)
    try {
      const { level, new_per_day, public_name, exam_date, romaji } = u
      await api.saveSettings({ level, new_per_day: Number(new_per_day), romaji: !!romaji,
                               public_name: public_name || null, exam_date: exam_date || null })
      setSaved(true)
      onSaved?.()
    } catch (e) { alert(serverMsg(e.message)) }
    finally { setSaving(false) }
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
  if (!u)  return <div className="empty">{t('loading')}</div>

  return (
    <div className="screen">
      <h2 className="group-title">{lang === 'fa' ? 'زبان / Language' : 'Language / زبان'}</h2>
      <Seg options={Object.keys(LANGS)} value={lang} onChange={setLang} label={l => LANGS[l]} />
      <p className="note">{t('langNote')}</p>

      <h2 className="group-title">{t('study')}</h2>
      <div className="group">
        <label className="row">
          <div className="row-main"><div className="row-title">{t('myLevel')}</div><div className="row-sub">{t('myLevelSub')}</div></div>
          <select value={u.level} onChange={e => set('level', e.target.value)}>
            {LEVELS.filter(Boolean).map(l => <option key={l} value={l} disabled={!open.includes(l)}>{open.includes(l) ? l : `🔒 ${l}`}</option>)}
          </select>
        </label>
        <label className="row">
          <div className="row-main"><div className="row-title">{t('romajiSetting')}</div><div className="row-sub">{t('romajiSettingSub')}</div></div>
          <input type="checkbox" className="switch" checked={!!u.romaji} onChange={e => set('romaji', e.target.checked)} />
        </label>
        <label className="row">
          <div className="row-main"><div className="row-title">{t('perDay')}</div></div>
          <select value={u.new_per_day} onChange={e => set('new_per_day', e.target.value)}>
            {[0, 5, 10, 15, 20, 30, 50].map(n => <option key={n} value={n}>{num(n)}</option>)}
          </select>
        </label>
        <label className="row">
          <div className="row-main"><div className="row-title">{t('examDate')}</div></div>
          <input type="date" value={u.exam_date || ''} onChange={e => set('exam_date', e.target.value)} />
        </label>
      </div>


      {open.length < LEVELS.filter(Boolean).length && <LevelPath compact />}

      <h2 className="group-title">{t('ranking')}</h2>
      <div className="group">
        <label className="row">
          <div className="row-main"><div className="row-title">{t('displayName')}</div></div>
          <input type="text" maxLength={24} placeholder={t('hidden')} dir="auto" value={u.public_name || ''}
            onChange={e => set('public_name', e.target.value)} />
        </label>
      </div>
      <p className="note">{t('rankingNote')}</p>

      <div style={{ marginTop: 20 }}>
        <button className="btn" onClick={save} disabled={saving}>{saving ? t('saving') : saved ? t('saved') : t('save')}</button>
      </div>

      <h2 className="group-title" style={{ marginTop: 32 }}>{t('myWords')}</h2>
      <form onSubmit={addWord} className="group">
        <label className="row"><div className="row-main"><div className="row-title">{t('word')}</div></div>
          <input type="text" placeholder="猫舌" value={form.word} required className="jp"
            onChange={e => setForm(f => ({ ...f, word: e.target.value }))} /></label>
        <label className="row"><div className="row-main"><div className="row-title">{t('reading')}</div></div>
          <input type="text" placeholder="ねこじた" value={form.reading} className="jp"
            onChange={e => setForm(f => ({ ...f, reading: e.target.value }))} /></label>
        <label className="row"><div className="row-main"><div className="row-title">{t('meaning')}</div></div>
          <input type="text" placeholder={t('meaningPh')} dir="auto" value={form.meaning} required
            onChange={e => setForm(f => ({ ...f, meaning: e.target.value }))} /></label>
        <button className="row" type="submit"><Icon name="plus" style={{ color: 'var(--link)' }} /><div className="row-main"><div className="row-title" style={{ color: 'var(--link)', fontWeight: 600 }}>{t('addWord')}</div></div></button>
      </form>
      <p className="note">{t('myWordsNote')}</p>

      {words.length === 0 && <div className="empty-mini"><Art id="notebook" size={88} /><span>{t('myWordsEmpty')}</span></div>}
      {words.length > 0 && (
        <div className="group" style={{ marginTop: 12 }}>
          {words.map(w => (
            <div className="row" key={w.id}>
              <bdi className="jp" style={{ fontSize: 19, fontWeight: 600 }}>{w.kanji}</bdi>
              <div className="row-main"><div className="row-sub" style={{ marginTop: 0 }}>{w.reading && <bdi className="jp">{w.reading}</bdi>}{w.reading ? ': ' : ''}<bdi>{w.english}</bdi></div></div>
              <button className="btn-text btn-danger" onClick={() => delWord(w)}>{t('del')}</button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
