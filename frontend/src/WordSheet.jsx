// The word page: one sheet for a word, the same wherever it is tapped (a review card, a quiz
// result, the town on Home, a kanji page, Progress). It shows the word, your record with it (the
// app's one rule: known = your latest answer was right), each kanji in it (tap: its kanji page),
// the example sentence, "See it in anime" and grammar whose examples use the word.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from './api'
import { useT, meaningOf, exampleOf } from './i18n'
import { Example, LevelTag } from './levels'
import { lookUp } from './lookup'
import WordVoice from './WordVoice'
import AnimeButton from './AnimeLines'
import Icon from './Icon'
import Loading from './Loading'
import CatSprite from './CatSprite'
import { navigate } from './hooks/useTelegram'
import { PointRow } from './grammar/Point'
import { useInkRise } from './fx/spark'
import './word.css'

const WS = {
  en: {
    loading: 'Loading…', close: 'Close', back: 'Back',
    state: { new: 'New word', learning: 'Learning', known: 'You know it' },
    stateSub: {
      new: 'Not in your cards yet.',
      learning: 'In your cards. Answer it right once to know it.',
      known: 'Your latest answer was right.',
    },
    nextIn: n => (n <= 0 ? 'Next review: today' : n === 1 ? 'Next review: tomorrow' : `Next review in ${n} days`),
    add: 'Add to my cards', adding: 'Adding…', added: 'In your cards ✓', locked: 'Opens with its level',
    record: (r, n) => `Answered right ${r} of ${n}`, missed: d => `Last missed ${d}`,
    kanji: 'Kanji in this word', kState: { new: 'Not learned yet', learning: 'Learned', mastered: 'Mastered', locked: 'Locked in' },
    example: 'Example sentence', listen: 'Listen', sentence: 'Sentence', word: 'Word',
    grammar: 'Grammar with this word', practice: 'Practice now',
  },
  fa: {
    loading: 'در حال بارگذاری…', close: 'بستن', back: 'بازگشت',
    state: { new: 'واژهٔ تازه', learning: 'در حال یادگیری', known: 'بلدید' },
    stateSub: {
      new: 'هنوز در کارت‌های شما نیست.',
      learning: 'در کارت‌های شماست. یک بار درست جواب بدهید تا «بلدید» شود.',
      known: 'آخرین جواب شما درست بود.',
    },
    nextIn: n => (n <= 0 ? 'مرور بعدی: امروز' : n === 1 ? 'مرور بعدی: فردا' : `مرور بعدی: ${n.toLocaleString('fa-IR')} روز دیگر`),
    add: 'افزودن به کارت‌هایم', adding: 'در حال افزودن…', added: 'در کارت‌های شما ✓', locked: 'همراه با سطح خودش باز می‌شود',
    record: (r, n) => `${r} بار از ${n} بار درست جواب داده‌اید`, missed: d => `آخرین اشتباه: ${d}`,
    kanji: 'کانجی‌های این واژه', kState: { new: 'هنوز یاد نگرفته‌اید', learning: 'یاد گرفته‌اید', mastered: 'مسلط شده‌اید', locked: 'تثبیت‌شده' },
    example: 'جملهٔ نمونه', listen: 'شنیدن', sentence: 'جمله', word: 'واژه',
    grammar: 'دستور زبان با این واژه', practice: 'تمرین کنید',
  },
}

function daysFromToday(iso) {
  if (!iso) return null
  return Math.round((new Date(iso + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000)
}

export default function WordSheet({ id, onClose, prev }) {
  const { lang, num } = useT()
  const s = WS[lang] || WS.en
  const [w, setW] = useState(null)
  const [err, setErr] = useState(null)
  const [adding, setAdding] = useState(null)            // null | 'busy' | 'done'
  const risen = useInkRise(w?.kanji)
  useEffect(() => { api.word(id).then(setW).catch(e => setErr(e.message)) }, [id])

  async function add() {
    setAdding('busy')
    try { await api.addReview(w.id); setAdding('done'); api.event('word_page_add') } catch { setAdding(null) }
  }
  const me = w?.me
  const date = d => new Date(d + 'T00:00:00').toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US', { month: 'short', day: 'numeric' })
  const due = daysFromToday(me?.due)

  function practice() {
    onClose()
    navigate('quiz', { mode: 'meaning', level: null, topic: null, missed: false, count: 6, retry: false, timeLimit: 0, around: w.id })
  }

  return createPortal(
    <div className="ws-back" onClick={onClose}>
      <div className="ws-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={w?.kanji || s.word}>
        <CatSprite name="wave" size={64} once className="ws-cat" />
        <div className="ws-scroll">
        <div className="ws-grip" aria-hidden="true" />
        {prev && <button className="chip ws-prev" onClick={onClose} aria-label={s.back}>
          <Icon name="chev" size={14} className="ws-prev-ic" /><span className="jp" lang="ja">{prev}</span></button>}
        <button className="icon-btn ws-close" onClick={onClose} aria-label={s.close}><Icon name="x" /></button>
        {err && <div className="empty">{err}</div>}
        {!w && !err && <Loading className="loading jp" size={90} text={s.loading} />}
        {w && <>
          <header className="ws-hero">
            {w.reading && w.reading !== w.kanji && <div className="ws-reading jp" lang="ja">{w.reading}</div>}
            <div ref={risen} className="ws-word jp" lang="ja">{w.kanji}</div>
            <div className="ws-mean" dir="auto">{meaningOf(w, lang)}</div>
            <div className="ws-chips">
              <WordVoice word={w} label={s.listen} />
              <LevelTag level={w.level} />
            </div>
            <p className={`ws-pill is-${me.state}`}>
              <b>{s.state[me.state]}{me.state === 'known' ? ' ✓' : ''}</b>
              {me.in_cards && due != null && me.state !== 'new' ? <span> · {s.nextIn(due)}</span> : <span> · {s.stateSub[me.state]}</span>}
            </p>
            {me.answers > 0 && <small className="ws-record">{s.record(num(me.right), num(me.answers))}{me.last_miss ? ` · ${s.missed(date(me.last_miss))}` : ''}</small>}
          </header>

          {w.kanji_in.length > 0 && <section className="ws-block">
            <h3 className="ws-label">{s.kanji}</h3>
            <div className="ws-kanji">
              {w.kanji_in.map(k => (
                <button key={k.kanji} className={`ws-k is-${k.state}`} onClick={() => lookUp({ kind: 'kanji', ch: k.kanji })}
                  aria-label={`${k.kanji} · ${lang === 'fa' ? k.fa : k.kw} · ${s.kState[k.state]}`}>
                  <span className="ws-k-g jp" lang="ja">{k.kanji}</span>
                  <span className="ws-k-t"><b dir="auto">{lang === 'fa' ? k.fa : k.kw}</b><small>{s.kState[k.state]}</small></span>
                </button>
              ))}
            </div>
          </section>}

          {w.example_jp && <section className="ws-block ws-example">
            <h3 className="ws-label">{s.example}</h3>
            <p className="example-jp ex-line" dir="ltr"><Example text={w.example_jp} target={w.example_target} />
              <WordVoice word={w} part="sentence" label={s.listen} /></p>
            <p className="example-en" dir="auto">{exampleOf(w, lang)}</p>
          </section>}

          <section className="ws-block"><AnimeButton word={w} variant="card" /></section>

          {w.grammar?.length > 0 && <section className="ws-block">
            <h3 className="ws-label">{s.grammar}</h3>
            <div className="g-rows">{w.grammar.map(p => <PointRow key={p.id} p={p} />)}</div>
          </section>}

          <div className="ws-actions">
            {me.in_cards || adding === 'done' ? <span className="btn-plain ws-in">{s.added}</span>
              : me.can_add ? <button className="btn-plain" disabled={adding === 'busy'} onClick={add}>{adding === 'busy' ? s.adding : s.add}</button>
              : <span className="btn-plain ws-in is-off">{s.locked}</span>}
            {me.can_add && <button className="btn ws-practice" onClick={practice}>{s.practice}</button>}
          </div>
        </>}
        </div>
      </div>
    </div>,
    document.body,
  )
}
