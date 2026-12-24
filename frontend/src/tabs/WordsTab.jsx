// Words: today's flashcards, search, and the words you have met: all, the ones to fix (missed last time),
// and your own. A tap opens the word's page.
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { saved } from '../saved'
import { useT, meaningOf, inputDir } from '../i18n'
import { useMe } from '../levels'
import { wordLink } from '../lookup'
import { visit } from '../visit'
import { askConfirm } from '../hooks/useTelegram'
import CatSprite from '../CatSprite'
import Icon from '../Icon'
import Loading from '../Loading'
import LoadError from '../LoadError'
import TabHead from '../TabHead'
import Press from '../motion/Press'

const PAGE = 30
const VIEWS = ['all', 'fix', 'mine']
const FRONT = `/words?mine=1&limit=${PAGE}&offset=0`       // the list the tab opens with (kept by saved.js)
const ask = (view, q, offset) => q ? api.words({ search: q, limit: PAGE, offset })
  : api.words({ limit: PAGE, offset, ...(view === 'fix' ? { fix: true } : view === 'mine' ? { level: 'MY' } : { mine: true }) })

function WordRow({ w, onDelete }) {
  const { t, lang } = useT()
  const label = { known: t('wsKnown'), learning: t('wsLearning'), new: t('wsNew') }
  return (
    <li {...wordLink(w)}>
      <span className={`finder-dot is-${w.state}`} aria-hidden="true" />
      <span className="finder-w"><b className="jp" lang="ja">{w.kanji}</b>{w.reading && w.reading !== w.kanji && <span className="jp" lang="ja"> {w.reading}</span>}
        <small dir="auto">{meaningOf(w, lang)}</small></span>
      {onDelete
        ? <button className="btn-text btn-danger" onClick={e => { e.stopPropagation(); onDelete(w) }}>{t('del')}</button>
        : <span className={`finder-state is-${w.state}`}>{label[w.state]}</span>}
    </li>
  )
}

// Words and kanji missed again and again: the bot sends either list, with the meanings, as a PDF to your chat
function MistakesPdf() {
  const { t } = useT()
  const [n, setN] = useState(null)
  useEffect(() => { api.mistakes().then(setN).catch(() => {}) }, [])       // the list below shows its own load error
  if (!n) return null
  const parts = ['words', 'kanji'].filter(p => n[p])
  if (!parts.length) return <p className="note pdf-none">{t('pdfNone', n.least)}</p>
  return (
    <section className="pdf-card">
      <b>{t('pdfTitle')}</b>
      <p>{t('pdfSub', n.least)}</p>
      {parts.map(p => <PdfButton key={p} part={p} n={n[p]} />)}
    </section>
  )
}

function PdfButton({ part, n }) {
  const { t, serverMsg } = useT()
  const [state, setState] = useState(null)        // null | 'busy' | 'sent'
  const [err, setErr] = useState(null)
  async function send() {
    setState('busy'); setErr(null)
    try { await api.mistakesPdf(part); setState('sent') }
    catch (e) { setErr(serverMsg(e.message)); setState(null) }
  }
  return (
    <>
      <button className="btn-plain" onClick={send} disabled={state === 'busy'}>
        <Icon name={state === 'sent' ? 'check' : 'send'} size={18} />{state === 'busy' ? t('pdfSending') : t(`pdf_${part}`, n)}</button>
      {state === 'sent' && <p className="pdf-sent" role="status">{t('pdfSent')}</p>}
      {err && <p className="pdf-bad" role="alert">{err}</p>}
    </>
  )
}

// Your own word, from class, work or anime: straight into the flashcards
function AddWord({ onAdded }) {
  const { t, serverMsg } = useT()
  const [form, setForm] = useState({ word: '', reading: '', meaning: '' })
  const [busy, setBusy] = useState(false)
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))
  async function add(e) {
    e.preventDefault()
    setBusy(true)
    try { onAdded(await api.addMyWord(form.word, form.reading, form.meaning)); setForm({ word: '', reading: '', meaning: '' }) }
    catch (e) { alert(serverMsg(e.message)) }
    finally { setBusy(false) }
  }
  return (
    <>
      <form onSubmit={add} className="group">
        <label className="row"><div className="row-main"><div className="row-title">{t('word')}</div></div>
          <input type="text" placeholder="猫舌" value={form.word} required className="jp" onChange={set('word')} /></label>
        <label className="row"><div className="row-main"><div className="row-title">{t('reading')}</div></div>
          <input type="text" placeholder="ねこじた" value={form.reading} className="jp" onChange={set('reading')} /></label>
        <label className="row"><div className="row-main"><div className="row-title">{t('meaning')}</div></div>
          <input type="text" placeholder={t('meaningPh')} dir={inputDir(form.meaning)} value={form.meaning} required onChange={set('meaning')} /></label>
        <button className="row" type="submit" disabled={busy}><Icon name="plus" style={{ color: 'var(--link)' }} /><div className="row-main"><div className="row-title" style={{ color: 'var(--link)', fontWeight: 600 }}>{t('addWord')}</div></div></button>
      </form>
      <p className="note">{t('myWordsNote')}</p>
    </>
  )
}

export default function WordsTab({ onOpen, onQuizMissed, gated }) {
  const { t, num, serverMsg } = useT()
  const { me } = useMe()
  const [q, setQ] = useState('')
  const [view, setView] = useState(() => (VIEWS.includes(visit.wordsView) ? visit.wordsView : 'all'))
  const front = () => (view === 'all' && !q.trim() ? saved(FRONT) : null)
  const [list, setList] = useState(() => front()?.words || null)
  const [total, setTotal] = useState(() => front()?.total || 0)
  const [err, setErr] = useState(null)
  const [more, setMore] = useState(false)
  const [tries, setTries] = useState(0)
  const query = q.trim()
  const today = me?.today                                   // the words of today's deck: kanji and grammar have their own pages
  const due = today ? (today.kinds?.word || 0) + (today.kinds?.it || 0) + today.new : 0
  const listOf = useRef()                         // the view and search the list belongs to
  listOf.current = `${view} ${query}`
  const show = v => { setView(v); visit.wordsView = v }

  useEffect(() => {
    let live = true
    const kept = front()
    setList(kept?.words || null); setTotal(kept?.total || 0); setErr(null)
    const id = setTimeout(() => {
      ask(view, query, 0).then(d => { if (live) { setList(d.words); setTotal(d.total) } })
        .catch(e => { if (live && !kept) setErr(e.message) })
    }, query ? 250 : 0)
    return () => { live = false; clearTimeout(id) }
  }, [view, query, tries])

  async function showMore() {
    const mine = listOf.current
    setMore(true)
    try { const d = await ask(view, query, list.length); if (listOf.current === mine) setList(l => [...l, ...d.words]) } catch (e) { alert(serverMsg(e.message)) }
    setMore(false)
  }
  const remove = w => askConfirm(t('delConfirm', w.kanji), () =>
    api.delMyWord(w.id).then(() => { setList(l => l.filter(x => x.id !== w.id)); setTotal(n => n - 1) }).catch(e => alert(serverMsg(e.message))))

  const mine = view === 'mine' && !query
  return (
    <div className="screen words-tab">
      <TabHead title={t('titles.words')} />
      {!gated && <Press className={due ? 'btn' : 'btn-plain'} onClick={() => onOpen('review', null, { reviewKinds: 'word,it' })}>
        <Icon name="cards" size={20} />{due ? t('reviewN', due) : t('allCaughtUp')}</Press>}
      <section className="finder">
        <label className="finder-box">
          <Icon name="search" size={18} />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t('wordSearch')} aria-label={t('wordSearch')} dir={inputDir(q)} />
        </label>
        {!query && (
          <div className="pt-tabs" role="tablist" aria-label={t('titles.words')}>
            {VIEWS.map(v => <button key={v} role="tab" aria-selected={view === v} className="pt-tab" onClick={() => show(v)}>{t(`wv_${v}`)}</button>)}
          </div>
        )}
        {view === 'fix' && !query && <MistakesPdf />}
        {err ? <LoadError message={err} say={m => t('wordsFailed', m)} onRetry={() => setTries(n => n + 1)} />
          : list == null ? <Loading className="empty" size={70} text={t('loading')} />
          : list.length === 0 ? <div className="empty-mini"><CatSprite name={view === 'fix' && !query ? 'lazy' : 'search'} size={84} />
              <span>{query ? t('noResults') : view === 'fix' ? t('noMissedYet') : mine ? t('noMyWords') : t('noWordsYet')}</span></div>
          : <>
            {view === 'fix' && !query && <button className="btn-plain fix-quiz" onClick={onQuizMissed}><Icon name="quiz" size={18} />{t('quizMe')}</button>}
            <ul className="finder-list">{list.map(w => <WordRow key={w.id} w={w} onDelete={mine ? remove : null} />)}</ul>
            {list.length < total && <button className="btn-text finder-more" disabled={more} onClick={showMore}>{t('showMore', num(total - list.length))}</button>}
          </>}
        {mine && list && <AddWord onAdded={w => { setList(l => [...(l || []), { ...w, state: 'learning' }]); setTotal(n => n + 1) }} />}
      </section>
    </div>
  )
}
