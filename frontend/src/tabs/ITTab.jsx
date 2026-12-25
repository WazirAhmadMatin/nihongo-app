// IT Japanese: a 23-step course from the job ad to the client demo.
// Made to be easy to follow: furigana over every kanji, the step's key words first,
// tap a marked word to see what it means, listen to each line, and hide the English to test yourself.
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { useT } from '../i18n'
import AnimeButton from '../AnimeLines'
import Icon from '../Icon'
import { useVoiceGlow } from '../fx/spark'
import { trackScreen } from '../track'
import { onStopSounds } from '../sounds'
import { useBack, useLeaveGuard, confirmLeave } from '../hooks/useTelegram'
import { visit } from '../visit'
import Loading from '../Loading'
import LoadError from '../LoadError'

const S = {
  en: {
    lede: 'From the job ad to the client demo, in 23 steps.',
    chapters: ['Getting the job', 'On the project team', 'Reading specs'],
    done: (a, b) => `${a} of ${b} stories done`, counts: c => `${c.vocab} words · ${c.expressions} phrases · ${c.templates} emails`,
    begin: 'Start', cont: 'Continue',
    story: 'Story', words: 'Words', phrases: 'Phrases', emails: 'Emails', specs: 'Specs',
    keyFirst: 'Key words first', keyPhrases: 'Key phrases', readListen: 'Read and listen', playAll: 'Play the whole story', stop: 'Stop',
    tapHint: 'Tap an underlined word to see what it means.',
    check: 'Check yourself', checkAgain: 'Try the check again', back: 'Back',
    leaveCheck: 'Leave this check? Your answers so far are not saved.',
    score: (a, b) => `${a} of ${b} right`, passed: 'Step done!', notYet: '2 of 3 right passes the step.',
    best: p => `Best ${p}%`,
    add: 'Add to reviews', added: 'In your reviews', friends: 'Friends', polite: 'Polite', veryPolite: 'Very polite',
    subject: 'Subject', copy: 'Copy', copied: 'Copied', when: 'When',
    loading: 'Loading…', furigana: 'Furigana', english: 'English', listen: 'Listen', close: 'Close',
    tapToShow: 'Tap to show the English', nextStep: 'Next step',
  },
  fa: {
    lede: 'از آگهی کار تا دموی مشتری، در ۲۳ گام.',
    chapters: ['پیدا کردن کار', 'در تیم پروژه', 'خواندن مشخصات فنی'],
    done: (a, b) => `${a} از ${b} داستان انجام شد`, counts: c => `${c.vocab} واژه · ${c.expressions} عبارت · ${c.templates} ایمیل`,
    begin: 'شروع', cont: 'ادامه',
    story: 'داستان', words: 'واژه‌ها', phrases: 'عبارت‌ها', emails: 'ایمیل‌ها', specs: 'مشخصات',
    keyFirst: 'اول واژه‌های کلیدی', keyPhrases: 'عبارت‌های کلیدی', readListen: 'بخوانید و گوش بدهید', playAll: 'پخش همهٔ داستان', stop: 'توقف',
    tapHint: 'روی واژهٔ خط‌دار بزنید تا معنایش را ببینید.',
    check: 'خودتان را بسنجید', checkAgain: 'دوباره امتحان کنید', back: 'قبلی',
    leaveCheck: 'از این آزمون خارج می‌شوید؟ پاسخ‌هایی که تا اینجا دادید ذخیره نمی‌شوند.',
    score: (a, b) => `${a} از ${b} درست`, passed: 'این گام انجام شد!', notYet: 'برای تمام کردن این گام، ۲ جواب درست از ۳ سؤال کافی است.',
    best: p => `بهترین ${p}٪`,
    add: 'افزودن به مرور', added: 'در مرورهای شما', friends: 'دوستانه', polite: 'مؤدبانه', veryPolite: 'خیلی مؤدبانه',
    subject: 'موضوع', copy: 'کپی', copied: 'کپی شد', when: 'چه وقت',
    loading: 'در حال بارگذاری…', furigana: 'فوریگانا', english: 'انگلیسی', listen: 'گوش بدهید', close: 'بستن',
    tapToShow: 'برای دیدن انگلیسی بزنید', nextStep: 'گام بعدی',
  },
}
const useS = () => { const { lang } = useT(); return S[lang] || S.en }

// ── Shared view settings: furigana and English on/off (remembered on this phone) ──
const View = createContext({ furi: true, en: true, words: {}, openWord: () => {}, clips: null, play: () => {}, playing: null })
const useView = () => useContext(View)
function remembered(key, dflt) {
  const [v, setV] = useState(() => { try { const x = localStorage.getItem(key); return x == null ? dflt : x === '1' } catch { return dflt } })
  const set = x => { setV(x); try { localStorage.setItem(key, x ? '1' : '0') } catch { /* storage off */ } }
  return [v, set]
}

// Clips of the course (made by tools/build_voices_zonos.py --what it); missing list = no audio yet
let clipList = null
function useClips() {
  const [c, setC] = useState(clipList)
  useEffect(() => {
    if (clipList) return
    fetch('/it_audio/clips.json').then(r => r.ok ? r.json() : []).then(l => { clipList = new Set(l); setC(clipList) })
      .catch(() => { clipList = new Set(); setC(clipList) })
  }, [])
  return c
}

// One player for the whole screen: a single clip, or a list played one after another
function usePlayer() {
  const audio = useRef(null)
  const queue = useRef([])
  const gap = useRef(null)                                    // the short rest between two clips
  const [playing, setPlaying] = useState(null)
  function stop() { clearTimeout(gap.current); queue.current = []; audio.current?.pause(); setPlaying(null) }
  function next() {
    const id = queue.current.shift()
    if (!id) return setPlaying(null)
    if (!audio.current) audio.current = new Audio()
    const a = audio.current
    a.onended = () => { gap.current = setTimeout(next, 250) }
    a.onerror = () => next()
    a.src = `/it_audio/${id}.m4a?v=2`                       // raise it when all are recorded again: phones keep a clip for a day
    setPlaying(id)
    a.play().catch(() => setPlaying(null))
  }
  function play(ids) { stop(); queue.current = [...ids]; next() }
  // leaving the screen (or any screen change) stops the list, so no clip starts later
  useEffect(() => { const off = onStopSounds(stop); return () => { off(); clearTimeout(gap.current); queue.current = []; audio.current?.pause() } }, [])
  return { play, stop, playing }
}

// Japanese with furigana; the step's key words are underlined and open their card when tapped
function Jp({ segs, text, big = false }) {
  const { furi, words, openWord } = useView()
  if (!segs) return <span className="jp" lang="ja">{text}</span>
  const groups = []
  for (const [s, r, w] of segs) {
    const last = groups[groups.length - 1]
    if (w && last && last.w === w) last.parts.push([s, r]); else groups.push({ w, parts: [[s, r]] })
  }
  const show = parts => parts.map(([s, r], i) => r && furi ? <ruby key={i}>{s}<rt>{r}</rt></ruby> : <span key={i}>{s}</span>)
  return (
    <span className={`jp it-jp ${big ? 'is-big' : ''} ${furi ? 'has-furi' : ''}`} lang="ja">
      {groups.map((g, i) => g.w && words[g.w]
        ? <button key={i} type="button" className="it-mark" onClick={e => { e.stopPropagation(); openWord(g.w) }}>{show(g.parts)}</button>
        : <span key={i}>{show(g.parts)}</span>)}
    </span>
  )
}

function PlayBtn({ id, label }) {
  const { clips, play, playing } = useView()
  const s = useS(), wave = useVoiceGlow(playing === id)
  if (!clips?.has(id)) return null
  return (
    <button ref={wave} type="button" className={`it-play ${playing === id ? 'is-on' : ''}`} onClick={e => { e.stopPropagation(); play([id]) }}
      aria-label={label || s.listen}><Icon name="sound" size={16} /></button>
  )
}

// An English line that hides when English is off; tap to peek
function En({ children }) {
  const { en } = useView()
  const s = useS()
  const [peek, setPeek] = useState(false)
  useEffect(() => setPeek(false), [en])
  if (en || peek) return <p className="it-en">{children}</p>
  return <button type="button" className="it-en-hidden" onClick={() => setPeek(true)}>{s.tapToShow}</button>
}

function Dialogue({ lines, cast, clipPrefix }) {
  return (
    <div className="it-dialogue">
      {lines.map((l, i) => (
        <div key={i} className={`it-line it-${{ main: 'me', woman2: 'me2' }[l.who] || 'them'}`}>
          <div className="it-line-head">
            {cast && <span className="it-who">{(cast[l.who] || '').split(' (')[0]}</span>}
            {clipPrefix && <PlayBtn id={`${clipPrefix}-${i}`} />}
          </div>
          <p><Jp segs={l.jp_r} text={l.jp} /></p>
          <En>{l.en}</En>
        </div>
      ))}
    </div>
  )
}

// The word card that opens over the screen
function WordSheet({ v, onClose, onAdded }) {
  const s = useS()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const k = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [onClose])
  async function add() {
    setBusy(true)
    try { await api.itAddWord(v.id); onAdded(v.id) } catch { /* stays not added */ }
    setBusy(false)
  }
  return createPortal(                       // on <body>: the screen's slide-in would trap a fixed sheet
    <div className="it-sheet-back" onClick={onClose}>
      <div className="it-sheet" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <WordCard v={v} onAdd={add} busy={busy} />
        <button className="btn-plain" onClick={onClose}>{s.close}</button>
      </div>
    </div>, document.body)
}

function WordCard({ v, onAdd, busy }) {
  const s = useS()
  return (
    <div className="it-word">
      <div className="it-word-head">
        <div className="it-word-title">
          <span className="it-reading jp" lang="ja">{v.reading}</span>
          <span className="it-term jp" lang="ja">{v.term}</span>
        </div>
        <span className="it-word-side">
          <PlayBtn id={v.id} />
          <span className="lv" style={v.level.startsWith('N') ? { '--lv': `var(--${v.level})` } : undefined}>{v.level}</span>
        </span>
      </div>
      <p className="it-meaning">{v.meaning}</p>
      <AnimeButton word={{ id: v.id, kanji: v.term, reading: v.reading, src: 'it' }} />
      <div className="it-example">
        <p><Jp segs={v.example_r} text={v.example} /> <PlayBtn id={`${v.id}-x`} /></p>
        <En>{v.example_en}</En>
      </div>
      {onAdd && <button className="btn-text it-add" disabled={v.added || busy} onClick={onAdd}>
        {v.added ? <><Icon name="check" size={16} /> {s.added}</> : <><Icon name="plus" size={16} /> {s.add}</>}
      </button>}
    </div>
  )
}

// A short check, scored on the server (answers arrive only after sending)
function Check({ task, questions }) {
  const s = useS()
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState([])
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useLeaveGuard(picks.length > 0 && !res, s.leaveCheck)
  const q = questions[i]
  async function send(all) {
    setBusy(true); setErr(null)
    try { setRes(await api.itFinish(task.id, all)) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  function pick(k) {
    const all = [...picks.slice(0, i), k]
    setPicks(all)
    if (i + 1 < questions.length) setI(i + 1); else send(all)
  }
  const opt = (q, k) => <Jp segs={q.options_r?.[k]} text={q.options[k]} />
  if (res) return (
    <div className="it-result">
      <div className={`feedback ${res.passed ? 'is-ok' : 'is-no'}`}>
        <b className={res.passed ? 'ok' : 'no'}>{s.score(res.correct, res.total)}</b>{' '}
        {res.passed ? s.passed : s.notYet}
      </div>
      <ol className="it-review">
        {questions.map((q, k) => (
          <li key={k}>
            <p><Jp segs={q.situation_r || q.q_r} text={q.situation || q.q} /></p>
            {picks[k] !== res.answers[k] && q.options[picks[k]] != null && <p className="it-no">✗ <s>{opt(q, picks[k])}</s></p>}
            <p className="it-ok">✓ {opt(q, res.answers[k])}</p>
            <p className="why">{res.why[k]}</p>
          </li>
        ))}
      </ol>
      <button className="btn-plain" onClick={() => { setRes(null); setI(0); setPicks([]) }}>{s.checkAgain}</button>
    </div>
  )
  return (
    <div className="it-check">
      <div className="counter"><span>{i + 1} / {questions.length}</span>
        {i > 0 && <button className="btn-text" onClick={() => setI(i - 1)}>{s.back}</button>}</div>
      <p className="it-q"><Jp segs={q.situation_r || q.q_r} text={q.situation || q.q} /></p>
      <p className="it-en it-q-en">{q.situation_en || q.q_en}</p>
      <div className="choices">
        {q.options.map((o, k) => (
          <button key={k} className="choice" disabled={busy} aria-pressed={picks[i] === k} onClick={() => pick(k)}>{opt(q, k)}</button>
        ))}
      </div>
      {err && <p className="note">{err}</p>}
    </div>
  )
}

function Story({ m, unit }) {
  const s = useS()
  const { clips, play, playing } = useView()
  const [open, setOpen] = useState(false)
  const words = m.vocab.map(id => unit.vocab.find(v => v.id === id)).filter(Boolean)
  const phrases = m.expressions.map(id => unit.expressions.find(e => e.id === id)).filter(Boolean)
  const lineIds = m.dialogue.map((_, i) => `${m.id}-${i}`)
  const canPlay = clips && lineIds.every(id => clips.has(id))
  return (
    <section>
      <p className="lede">{m.scene}</p>

      <h3 className="it-h"><span className="it-num">1</span>{s.keyFirst}</h3>
      <ul className="it-keys">
        {words.map(v => (
          <li key={v.id}>
            <span className="it-key-jp jp" lang="ja">{v.term}<small>{v.reading}</small></span>
            <span className="it-key-en">{v.meaning}</span>
          </li>
        ))}
      </ul>
      {phrases.length > 0 && <>
        <p className="it-subh">{s.keyPhrases}</p>
        <ul className="it-keys is-phrases">
          {phrases.map(e => (
            <li key={e.id}>
              <span className="it-key-jp"><Jp segs={e.phrase_r} text={e.phrase} /></span>
              <span className="it-key-en">{e.meaning}</span>
            </li>
          ))}
        </ul>
      </>}

      <h3 className="it-h"><span className="it-num">2</span>{s.readListen}</h3>
      {canPlay && (playing && lineIds.includes(playing)
        ? <button className="btn-plain it-playall" onClick={() => play([])}><Icon name="mute" size={18} /> {s.stop}</button>
        : <button className="btn-plain it-playall" onClick={() => play(lineIds)}><Icon name="sound" size={18} /> {s.playAll}</button>)}
      <p className="note it-tap">{s.tapHint}</p>
      <Dialogue lines={m.dialogue} cast={m.cast} clipPrefix={m.id} />

      <h3 className="it-h"><span className="it-num">3</span>{s.check}</h3>
      {open ? <Check task={m} questions={m.quiz} />
        : <button className="btn" onClick={() => setOpen(true)}>{s.check}{m.best != null && <span className="count">{s.best(m.best)}</span>}</button>}
    </section>
  )
}

function Words({ items, onAdded }) {
  const [busy, setBusy] = useState(null)
  async function add(v) {
    setBusy(v.id)
    try { await api.itAddWord(v.id); onAdded(v.id) } catch { /* stays not added */ }
    setBusy(null)
  }
  return <ul className="it-words">{items.map(v => <li key={v.id}><WordCard v={v} busy={busy === v.id} onAdd={() => add(v)} /></li>)}</ul>
}

function Phrases({ items }) {
  const s = useS()
  return (
    <ul className="it-phrases">
      {items.map(e => (
        <li key={e.id} className="it-phrase">
          <div className="it-word-head">
            <p className="it-phrase-jp"><Jp segs={e.phrase_r} text={e.phrase} big /></p>
            <PlayBtn id={e.id} />
          </div>
          <p className="it-meaning">{e.meaning}</p>
          <AnimeButton word={{ id: e.id, kanji: e.phrase, reading: e.reading, src: 'it' }} />
          <p className="it-when">{e.when}</p>
          <dl className="it-ladder">
            {[[s.friends, 'casual'], [s.polite, 'polite'], [s.veryPolite, 'very_polite']]
              .filter(([, k]) => e.register[k]).map(([label, k]) =>
                <div key={k}><dt>{label}</dt><dd><Jp segs={e.register[k + '_r']} text={e.register[k]} /></dd></div>)}
          </dl>
          <Dialogue lines={e.dialogue} clipPrefix={e.id} />
          {e.warning && <p className="it-warn">{e.warning}</p>}
        </li>
      ))}
    </ul>
  )
}

function Emails({ items }) {
  const s = useS()
  const [copied, setCopied] = useState(null)
  const chat = t => t.subject.startsWith('（')
  function copy(t) {
    navigator.clipboard?.writeText(`${chat(t) ? '' : t.subject + '\n\n'}${t.body}`)
      .then(() => { setCopied(t.id); setTimeout(() => setCopied(null), 1500) }).catch(() => {})
  }
  return items.map(t => (
    <article key={t.id} className="it-mail">
      <h3 className="it-mail-title">{t.title}</h3>
      <p className="it-when">{s.when}: {t.when}</p>
      <p className="it-gist">{t.gist}</p>
      {!chat(t) && <p className="it-subject"><b>{s.subject}:</b> <Jp segs={t.subject_r} text={t.subject} /></p>}
      <div className="it-body">{t.body_r.map((l, k) => <p key={k}>{l.length ? <Jp segs={l} /> : ' '}</p>)}</div>
      <button className="btn-plain" onClick={() => copy(t)}>{copied === t.id ? s.copied : s.copy}</button>
      <ul className="it-tips">{t.tips.map((x, k) => <li key={k}>{x}</li>)}</ul>
    </article>
  ))
}

function Specs({ items }) {
  return items.map(d => (
    <article key={d.id} className="it-spec">
      <h3 className="it-mail-title">{d.title}</h3>
      <div className="it-body">{d.spec_r.map((l, k) => <p key={k}><Jp segs={l} /></p>)}</div>
      <Check task={d} questions={d.questions} />
    </article>
  ))
}

function Toggles() {
  const s = useS()
  const v = useView()
  return (
    <div className="it-toggles">
      <button className="chip" aria-pressed={v.furi} onClick={() => v.setFuri(!v.furi)}><ruby>振<rt>ふ</rt></ruby> {s.furigana}</button>
      <button className="chip" aria-pressed={v.en} onClick={() => v.setEn(!v.en)}>A {s.english}</button>
    </div>
  )
}

function Unit({ id, next, onBack, onNext }) {
  const s = useS()
  const [u, setU] = useState(null)
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('story')
  const [word, setWord] = useState(null)
  const [furi, setFuri] = remembered('itFuri', true)
  const [en, setEn] = remembered('itEn', true)
  const clips = useClips()
  const player = usePlayer()
  // Telegram's back: closes the word sheet, then back to the list of steps
  useBack(() => (word ? setWord(null) : confirmLeave(onBack)))
  useEffect(() => { trackScreen(`it/${id}`) }, [id])
  const load = () => { setErr(null); api.itUnit(id).then(setU).catch(e => setErr(e.message)) }
  useEffect(() => { setU(null); setTab('story'); load(); window.scrollTo(0, 0) }, [id])
  useEffect(() => () => player.stop(), [id])                       // leaving a step stops the sound
  if (err) return <LoadError message={err} onRetry={load} />
  if (!u) return <Loading className="loading jp" size={100} text={s.loading} />
  const words = Object.fromEntries(u.vocab.map(v => [v.id, v]))
  const markAdded = vid => setU(x => ({ ...x, vocab: x.vocab.map(v => v.id === vid ? { ...v, added: true } : v) }))
  const tabs = [['story', s.story, u.missions.length], ['words', s.words, u.vocab.length], ['phrases', s.phrases, u.expressions.length],
                ['emails', s.emails, u.templates.length], ['specs', s.specs, u.drills.length]].filter(t => t[2])
  const n = Number(id.slice(1))
  return (
    <View.Provider value={{ furi, setFuri, en, setEn, words, openWord: setWord, clips, ...player }}>
      <div className="screen">
        <p className="it-stepno">{n} / 23</p>
        <h1 className="it-title"><Jp segs={null} text={u.unit.title} /></h1>
        <p className="it-sub">{u.unit.title_en}</p>
        <p className="note">{u.unit.goal}</p>
        <Toggles />
        <div className="seg scroll it-tabs" role="tablist">
          {tabs.map(([k, label]) => <button key={k} aria-pressed={tab === k} onClick={() => { player.stop(); setTab(k) }}>{label}</button>)}
        </div>
        {tab === 'story' && u.missions.map(m => <Story key={m.id} m={m} unit={u} />)}
        {tab === 'words' && <Words items={u.vocab} onAdded={markAdded} />}
        {tab === 'phrases' && <Phrases items={u.expressions} />}
        {tab === 'emails' && <Emails items={u.templates} />}
        {tab === 'specs' && <Specs items={u.drills} />}
        {next && <button className="btn-plain it-next" onClick={onNext}>{s.nextStep}: <span className="jp" lang="ja">{next.title}</span> ›</button>}
        {word && words[word] && <WordSheet v={words[word]} onClose={() => setWord(null)} onAdded={markAdded} />}
      </div>
    </View.Provider>
  )
}

export default function ITTab() {
  const { num } = useT()
  const s = useS()
  const [o, setO] = useState(null)
  const [err, setErr] = useState(null)
  const [unit, setUnit] = useState(() => visit.itUnit || null)
  const load = () => { setErr(null); return api.it().then(setO).catch(e => setErr(e.message)) }
  useEffect(() => { load() }, [])
  const open = id => { setUnit(id); visit.itUnit = id }
  if (unit) {
    const i = o?.units.findIndex(u => u.id === unit) ?? -1
    return <Unit id={unit} next={i >= 0 ? o.units[i + 1] : null}
      onBack={() => { open(null); load(); window.scrollTo(0, 0) }} onNext={() => open(o.units[i + 1].id)} />
  }
  if (err && !o) return <LoadError message={err} onRetry={load} />
  if (!o) return <Loading className="loading jp" size={100} text={s.loading} />
  const total = o.counts.missions
  const first = o.units.find(u => !(u.tasks && u.passed === u.tasks))
  return (
    <div className="screen">
      <section className="it-hero">
        <h1 className="it-title jp" lang="ja">しごとの日本語・IT</h1>
        <p className="it-sub">{s.lede}</p>
        <div className="progress" aria-hidden="true"><div style={{ width: `${100 * o.missions_done / total}%` }} /></div>
        <p className="note">{s.done(num(o.missions_done), num(total))} · {s.counts(Object.fromEntries(Object.entries(o.counts).map(([k, n]) => [k, num(n)])))}</p>
        {first && <button className="btn it-go" onClick={() => open(first.id)}>
          {o.missions_done ? s.cont : s.begin} · {num(Number(first.id.slice(1)))}. <span className="jp" lang="ja">{first.title}</span></button>}
      </section>
      {[1, 2, 3].map(ch => (
        <section key={ch}>
          <h2 className="group-title">{s.chapters[ch - 1]}</h2>
          <ol className="it-units">
            {o.units.filter(u => u.chapter === ch).map(u => {
              const n = Number(u.id.slice(1)); const done = u.tasks && u.passed === u.tasks
              return (
                <li key={u.id}>
                  <button className={`step ${done ? 'is-done' : ''} ${first?.id === u.id ? 'is-next' : ''}`} onClick={() => open(u.id)}>
                    <span className="step-dot" aria-hidden="true">{done ? <Icon name="check" size={16} /> : num(n)}</span>
                    <span className="step-text"><b className="jp" lang="ja">{u.title}</b><span>{u.title_en}</span></span>
                    <Icon name="chev" size={18} className="step-chev" />
                  </button>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}
