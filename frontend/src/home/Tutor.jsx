// The cat tutor: a short chat about today's word. The lesson is scripted: it shows the word,
// its example sentence and two small questions built from the app's own word list, then
// puts the word in your flashcards. Step 1 of Today's plan.
// When the server has an AI key (Gemini free tier) and today's questions aren't used up, the
// cat can also answer free questions and check your sentences; otherwise it stays scripted.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { m, AnimatePresence } from 'motion/react'
import { useT, meaningOf, exampleOf, inputDir, textDir } from '../i18n'
import { Example } from '../levels'
import { api } from '../api'
import { Art } from '../art'
import WordVoice from '../WordVoice'
import AnimeButton from '../AnimeLines'
import CatSprite from '../CatSprite'
import Icon from '../Icon'
import { HS } from './strings'
import { useBack } from '../hooks/useTelegram'

const POP = { initial: { opacity: 0, y: 10, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1 },
  transition: { type: 'spring', stiffness: 420, damping: 30 } }
const shuffle = (list, seed) => list.map((x, i) => [x, Math.sin(seed * 97 + i * 13.7)]).sort((a, b) => a[1] - b[1]).map(x => x[0])

// long words get smaller, so a word never breaks over two lines (いっしょ / に)
const WORD_SIZE = [60, 60, 60, 60, 50, 42, 34]

function WordCard({ w, s, lang }) {
  return (
    <div className="tutor-card">
      <p className="tutor-card-title">{s.wordOfDay}</p>
      <div className="tutor-card-word jp" lang="ja" style={{ fontSize: WORD_SIZE[Math.min([...(w.kanji || '')].length, 6)] }}>{w.kanji}</div>
      {w.reading && <div className="tutor-card-reading jp" lang="ja">({w.reading})</div>}
      <div className="tutor-card-meaning" dir="auto">{meaningOf(w, lang)}</div>
      <div className="tutor-card-hear"><WordVoice word={w} label={s.tapHear} text={s.tapHear} /><AnimeButton word={w} /></div>
    </div>
  )
}

function Sentence({ w, s, lang }) {
  return (
    <div className="tutor-sentence">
      <p className="jp ex-line" dir="ltr" lang="ja"><Example text={w.example_jp} target={w.example_target} /></p>
      <p className="tutor-sentence-tr" dir="auto">{exampleOf(w, lang)}</p>
      <WordVoice word={w} part="sentence" label={s.hearSentence} text={s.hearSentence} />
    </div>
  )
}

export default function Tutor({ word, onClose: close, onReview: review, onDone, nextLabel }) {
  const { lang } = useT()
  const s = HS[lang]
  const [w] = useState(word)                   // today's word, even after Home reloads
  // The word card is the first thing the chat shows, so leaving the chat (to the next step or back
  // to Today) counts as having met today's word: step 1 never stays "up next" forever.
  const marked = useRef(!!word.done)
  const markDone = () => {
    if (marked.current) return
    marked.current = true
    api.wordDone().then(() => onDone?.()).catch(() => {})
  }
  const onClose = () => { markDone(); close() }
  const onReview = () => { markDone(); review() }
  useBack(onClose, true, { over: true })                            // Telegram's back closes the chat
  const [log, setLog] = useState([])          // { who: 'cat' | 'me', text?, card?, sentence? }
  const [typing, setTyping] = useState(false)
  const [options, setOptions] = useState([])   // [{ label, go }]
  const [cheer, setCheer] = useState(0)
  const [finished, setFinished] = useState(false)
  const end = useRef(null)
  const timers = useRef([])
  const seed = useRef(Date.now() % 1000)
  const asked = useRef({ meaning: false, reading: false })
  const [ai, setAi] = useState(null)           // { on, left } from the server
  const [compose, setCompose] = useState(null) // null | 'ask' | 'check': the text box is open
  const [draft, setDraft] = useState('')
  const aiRef = useRef(null)
  aiRef.current = ai

  useEffect(() => { api.tutorStatus().then(setAi).catch(() => setAi(null)) }, [])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => { end.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }) }, [log, typing, options])

  // the cat "types" for a moment before each message
  function say(items, then) {
    setOptions([])
    let at = 0
    items.forEach((it, i) => {
      timers.current.push(setTimeout(() => setTyping(true), at))
      at += it.card || it.sentence ? 700 : Math.min(1300, 450 + (it.text || '').length * 12)
      timers.current.push(setTimeout(() => {
        setLog(l => [...l, { who: 'cat', ...it }])
        if (i === items.length - 1) { setTyping(false); then?.() }
      }, at))
      at += 120
    })
  }
  const me = text => setLog(l => [...l, { who: 'me', text }])
  const reply = (label, go) => ({ label, go: () => { me(label); go() } })

  const aiOpen = () => !!(aiRef.current?.on && aiRef.current.left > 0)
  // "Help me with 〜てもいい": the learner's latest mistake (or grammar point), one tap
  const helpWith = () => { const x = aiRef.current?.help_with; return x ? [reply(s.helpWith(x), () => askCat(s.helpAsk(x), 'ask', []))] : [] }
  const aiOptions = () => aiOpen() ? [...helpWith(), reply(s.askAnything, () => openAsk('ask')), reply(s.checkSentence, () => openAsk('check'))] : []

  const menu = () => setOptions([
    ...(w.example_jp ? [reply(s.showSentence, sentence)] : []),
    reply(s.quizMe, quizMeaning),
    ...aiOptions(),
    reply(s.gotIt, finish),
  ])

  // ── the AI part: free questions and "check my sentence" ──
  function openAsk(mode) {
    say([{ text: mode === 'check' ? s.checkPrompt(w.kanji) : s.askPrompt }], () => { setCompose(mode); setDraft('') })
  }

  async function send(e) {
    e?.preventDefault?.()
    const text = draft.trim()
    if (!text || !compose) return
    const mode = compose
    const history = log.filter(x => x.text).slice(-4).map(x => ({ who: x.who, text: x.text }))
    setCompose(null); setDraft('')
    me(text)
    askCat(text, mode, mode === 'ask' ? history : [])
  }

  async function askCat(text, mode, history) {
    setOptions([])
    setTyping(true)
    let r = null
    try { r = await api.tutorAsk({ text, mode, history, word_id: w.id }) } catch { r = null }
    setTyping(false)
    if (r) setAi(a => ({ ...(a || {}), on: a?.on ?? true, left: r.left ?? 0 }))
    if (r?.reply) {
      const more = (r.left ?? 0) > 0
      say([{ text: r.reply }], () => setOptions([
        ...(more ? [reply(mode === 'check' ? s.checkSentence : s.moreQ, () => openAsk(mode))] : []),
        reply(s.done, menu),
      ]))
      return
    }
    const why = r?.why
    say([{ text: why === 'user' ? s.aiUser : why === 'busy' ? s.aiBusy : why === 'off' ? s.aiOff : s.aiError }], menu)
  }

  function start() {
    if (w.done) say([{ text: s.seenToday(w.kanji) }, { card: true }], () => setOptions([
      reply(s.again, () => say([{ text: s.useIt(w.kanji) }], menu)),
      { label: nextLabel || s.startReview, go: onReview },
    ]))
    else say([{ text: s.hello }, { card: true }, { text: s.useIt(w.kanji) }], menu)
  }
  useEffect(start, [])

  function sentence() {
    say([{ text: s.sentenceIntro(w.kanji) }, { sentence: true }], () => setOptions([
      reply(s.quizMe, quizMeaning), reply(s.gotIt, finish),
    ]))
  }

  function question(kind) {
    asked.current[kind] = true
    const pick = kind === 'meaning' ? x => meaningOf(x, lang) : x => x.reading || x.kanji
    const right = pick(w)
    const choices = shuffle([w, ...(w.others || [])].map(pick).filter((x, i, a) => x && a.indexOf(x) === i), seed.current + kind.length)
    say([{ text: kind === 'meaning' ? s.askMeaning(w.kanji) : s.askReading(w.kanji) }], () => setOptions(choices.map(c => ({
      label: c, jp: kind === 'reading',
      go: () => {
        me(c)
        const ok = c === right
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(ok ? 'success' : 'error')
        if (ok) setCheer(n => n + 1)
        const next = kind === 'meaning' && w.reading && w.reading !== w.kanji && !asked.current.reading
        say([{ text: ok ? s.right[(seed.current + log.length) % s.right.length] : s.wrong(right) }],
          next ? () => say([{ text: s.after }], () => question('reading')) : finish)
      },
    }))))
  }
  const quizMeaning = () => question('meaning')

  function finish() {
    if (finished) return
    setFinished(true)
    markDone()
    setCheer(n => n + 1)
    say([{ text: s.saved(w.kanji) }], () => setOptions([{ label: s.backToday, go: onClose, plain: true }]))
  }

  return createPortal(
    <div className="tutor" role="dialog" aria-modal="true" aria-label={s.tutorName}>
      <header className="tutor-head">
        <button className="icon-btn tutor-back" onClick={onClose} aria-label={s.backToday}><Icon name="chev" size={20} /></button>
        <span className="tutor-avatar is-big"><Art id="cat_face" size={40} /><i className="tutor-dot" /></span>
        <div className="tutor-who"><b>{s.tutorName}</b><small>{s.online}</small></div>
      </header>

      <div className="tutor-log" aria-live="polite">
        {log.map((x, i) => (
          <m.div key={i} className={`tutor-row is-${x.who}`} {...POP}>
            {x.who === 'cat' && (i === 0 || log[i - 1].who !== 'cat' || x.text) && !(x.card || x.sentence)
              ? <span className="tutor-avatar"><Art id="cat_face" size={34} /></span> : x.who === 'cat' && <span className="tutor-avatar is-blank" />}
            {x.card ? <WordCard w={w} s={s} lang={lang} />
              : x.sentence ? <Sentence w={w} s={s} lang={lang} />
              : <p className="tutor-bubble" dir={textDir(x.text)}>{x.text}</p>}
          </m.div>
        ))}
        {typing && <div className="tutor-row is-cat"><span className="tutor-avatar"><Art id="cat_face" size={34} /></span>
          <p className="tutor-bubble tutor-typing" aria-label="…"><i /><i /><i /></p></div>}
        <AnimatePresence>
          {options.length > 0 && (
            <m.div className="tutor-options" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              {options.map(o => <button key={o.label} className={`tutor-opt ${o.jp ? 'jp' : ''} ${o.plain ? 'is-plain' : ''}`} onClick={o.go}>{o.label}</button>)}
            </m.div>
          )}
        </AnimatePresence>
        <div ref={end} />
      </div>
      {cheer > 0 && <CatSprite key={cheer} name={finished ? 'dance' : 'jump'} once size={150} className="tutor-fx" />}

      <footer className="tutor-foot">
        {compose && (
          <form className="tutor-ask" onSubmit={send}>
            <p className="tutor-ask-note">{s.privacy}{ai?.left ? ` · ${s.left(ai.left)}` : ''}</p>
            <div className="tutor-ask-row">
              <input className={`tutor-input ${compose === 'check' ? 'jp' : ''}`} value={draft} autoFocus dir={inputDir(draft)}
                maxLength={300} enterKeyHint="send" aria-label={compose === 'check' ? s.checkSentence : s.askAnything}
                placeholder={compose === 'check' ? s.placeholderCheck : s.placeholder}
                onChange={e => setDraft(e.target.value)} />
              <button className="btn tutor-send" type="submit" disabled={!draft.trim()}>{s.send}</button>
              <button className="icon-btn tutor-cancel" type="button" aria-label={s.done}
                onClick={() => { setCompose(null); menu() }}>×</button>
            </div>
          </form>
        )}
        {!compose && <button className="btn tutor-go" onClick={onReview}>
          <span>{nextLabel || s.startReview} {lang === 'fa' ? '←' : '→'}</span><small className="jp" lang="ja">{s.startReviewJp}</small>
        </button>}
      </footer>
    </div>, document.body)
}
