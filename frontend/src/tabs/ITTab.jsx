// IT Japanese: a 23-step course from the job ad to the client demo.
// Each step has a story (with a short check), words you can send to your reviews,
// work phrases with polite levels, model emails, and spec-reading drills.
import { useEffect, useState } from 'react'
import { api } from '../api'
import { useT } from '../i18n'
import { Art } from '../art'
import Icon from '../Icon'

const S = {
  en: {
    title: 'IT Japanese', lede: 'From the job ad to the client demo, in 23 steps.',
    chapters: ['Getting the job', 'On the project team', 'Reading specs'],
    done: (a, b) => `${a} of ${b} stories done`, counts: c => `${c.vocab} words · ${c.expressions} phrases · ${c.templates} emails`,
    all: 'All steps', story: 'Story', words: 'Words', phrases: 'Phrases', emails: 'Emails', specs: 'Specs',
    check: 'Check yourself', checkAgain: 'Try the check again', send: 'See my score', next: 'Next', back: 'Back',
    score: (a, b) => `${a} of ${b} right`, passed: 'Step done!', notYet: 'Almost: 2 of 3 right passes the step.',
    paw: n => `+${n} paw points`, answer: 'Answer', best: p => `Best ${p}%`,
    add: 'Add to reviews', added: 'In your reviews', friends: 'Friends', polite: 'Polite', veryPolite: 'Very polite',
    subject: 'Subject', copy: 'Copy', copied: 'Copied', tips: 'Tips', when: 'When',
    loading: 'Loading…', example: 'Example',
  },
  fa: {
    title: 'ژاپنی IT', lede: 'از آگهی کار تا دموی مشتری، در ۲۳ گام.',
    chapters: ['پیدا کردن کار', 'در تیم پروژه', 'خواندن مشخصات فنی'],
    done: (a, b) => `${a} از ${b} داستان انجام شد`, counts: c => `${c.vocab} واژه · ${c.expressions} عبارت · ${c.templates} ایمیل`,
    all: 'همهٔ گام‌ها', story: 'داستان', words: 'واژه‌ها', phrases: 'عبارت‌ها', emails: 'ایمیل‌ها', specs: 'مشخصات',
    check: 'خودت را بسنج', checkAgain: 'دوباره امتحان کن', send: 'نمره‌ام را ببینم', next: 'بعدی', back: 'قبلی',
    score: (a, b) => `${a} از ${b} درست`, passed: 'این گام انجام شد!', notYet: 'نزدیک بود: ۲ از ۳ درست کافی است.',
    paw: n => `+${n} امتیاز پنجه`, answer: 'پاسخ', best: p => `بهترین ${p}٪`,
    add: 'افزودن به مرور', added: 'در مرورهای تو', friends: 'دوستانه', polite: 'مؤدبانه', veryPolite: 'خیلی مؤدبانه',
    subject: 'موضوع', copy: 'کپی', copied: 'کپی شد', tips: 'نکته‌ها', when: 'کی',
    loading: 'در حال بارگذاری…', example: 'مثال',
  },
}

const WHO_SIDE = { main: 'me', woman2: 'me2', man: 'them' }

function Dialogue({ lines, cast }) {
  return (
    <div className="it-dialogue">
      {lines.map((l, i) => (
        <div key={i} className={`it-line it-${WHO_SIDE[l.who] || 'them'}`}>
          {cast && <span className="it-who">{(cast[l.who] || '').split(' (')[0]}</span>}
          <p className="jp" lang="ja">{l.jp}</p>
          <p className="it-en">{l.en}</p>
        </div>
      ))}
    </div>
  )
}

// A short check, scored on the server (answers arrive only after sending)
function Check({ task, questions, onDone }) {
  const { lang } = useT(); const s = S[lang] || S.en
  const [i, setI] = useState(0)
  const [picks, setPicks] = useState([])
  const [res, setRes] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const q = questions[i]
  async function send(all) {
    setBusy(true); setErr(null)
    try { const r = await api.itFinish(task.id, all); setRes(r); onDone?.(r) }
    catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }
  function pick(k) {
    const all = [...picks.slice(0, i), k]
    setPicks(all)
    if (i + 1 < questions.length) setI(i + 1); else send(all)
  }
  if (res) return (
    <div className="it-result">
      <div className={`feedback ${res.passed ? 'is-ok' : 'is-no'}`}>
        <b className={res.passed ? 'ok' : 'no'}>{s.score(res.correct, res.total)}</b>{' '}
        {res.passed ? s.passed : s.notYet}
        {res.paw_earned > 0 && <span className="it-paw"><Art id="icon_paw" size={18} />{s.paw(res.paw_earned)}</span>}
      </div>
      <ol className="it-review">
        {questions.map((q, k) => (
          <li key={k}>
            <p className="jp" lang="ja">{q.situation || q.q}</p>
            {picks[k] !== res.answers[k] && q.options[picks[k]] != null &&
              <p className="it-no">✗ <s className="jp" lang="ja">{q.options[picks[k]]}</s></p>}
            <p className="it-ok">✓ <span className="jp" lang="ja">{q.options[res.answers[k]]}</span></p>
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
      <p className="it-q jp" lang="ja">{q.situation || q.q}</p>
      <p className="it-en">{q.situation_en || q.q_en}</p>
      <div className="choices">
        {q.options.map((o, k) => (
          <button key={k} className="choice jp" lang="ja" disabled={busy} aria-pressed={picks[i] === k} onClick={() => pick(k)}>{o}</button>
        ))}
      </div>
      {err && <p className="note">{err}</p>}
    </div>
  )
}

function Story({ m, onDone }) {
  const { lang } = useT(); const s = S[lang] || S.en
  const [open, setOpen] = useState(false)
  return (
    <section>
      <p className="lede">{m.scene}</p>
      <Dialogue lines={m.dialogue} cast={m.cast} />
      {open ? <Check task={m} questions={m.quiz} onDone={onDone} />
        : <button className="btn" onClick={() => setOpen(true)}>{s.check}{m.best != null && <span className="count">{s.best(m.best)}</span>}</button>}
    </section>
  )
}

function Words({ items, onAdded }) {
  const { lang } = useT(); const s = S[lang] || S.en
  const [busy, setBusy] = useState(null)
  async function add(v) {
    setBusy(v.id)
    try { await api.itAddWord(v.id); onAdded(v.id) } catch { /* shown as not added */ }
    setBusy(null)
  }
  return (
    <ul className="it-words">
      {items.map(v => (
        <li key={v.id} className="it-word">
          <div className="it-word-head">
            <div>
              <span className="it-term jp" lang="ja">{v.term}</span>
              <span className="it-reading jp" lang="ja">{v.reading}</span>
            </div>
            <span className="lv" style={v.level.startsWith('N') ? { '--lv': `var(--${v.level})` } : undefined}>{v.level}</span>
          </div>
          <p className="it-meaning">{v.meaning}</p>
          <p className="example-jp" lang="ja">{v.example}</p>
          <p className="example-en">{v.example_en}</p>
          <button className="btn-text" disabled={v.added || busy === v.id} onClick={() => add(v)}>
            {v.added ? <><Icon name="check" size={16} /> {s.added}</> : <><Icon name="plus" size={16} /> {s.add}</>}
          </button>
        </li>
      ))}
    </ul>
  )
}

function Phrases({ items }) {
  const { lang } = useT(); const s = S[lang] || S.en
  return (
    <ul className="it-phrases">
      {items.map(e => (
        <li key={e.id} className="it-phrase">
          <p className="it-phrase-jp jp" lang="ja">{e.phrase}</p>
          <p className="it-reading jp" lang="ja">{e.reading}</p>
          <p className="it-meaning">{e.meaning}</p>
          <p className="it-when">{e.when}</p>
          <dl className="it-ladder">
            {[[s.friends, e.register.casual], [s.polite, e.register.polite], [s.veryPolite, e.register.very_polite]]
              .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="jp" lang="ja">{v}</dd></div>)}
          </dl>
          <Dialogue lines={e.dialogue} />
          {e.warning && <p className="it-warn">{e.warning}</p>}
        </li>
      ))}
    </ul>
  )
}

function Emails({ items }) {
  const { lang } = useT(); const s = S[lang] || S.en
  const [copied, setCopied] = useState(null)
  function copy(t) {
    const text = `${t.subject.startsWith('（') ? '' : t.subject + '\n\n'}${t.body}`
    navigator.clipboard?.writeText(text).then(() => { setCopied(t.id); setTimeout(() => setCopied(null), 1500) }).catch(() => {})
  }
  return items.map(t => (
    <article key={t.id} className="it-mail">
      <h3 className="it-mail-title">{t.title}</h3>
      <p className="it-when">{s.when}: {t.when}</p>
      {!t.subject.startsWith('（') && <p className="it-subject"><b>{s.subject}:</b> <span className="jp" lang="ja">{t.subject}</span></p>}
      <pre className="it-body jp" lang="ja">{t.body}</pre>
      <button className="btn-plain" onClick={() => copy(t)}>{copied === t.id ? s.copied : s.copy}</button>
      <p className="it-gist">{t.gist}</p>
      <ul className="it-tips">{t.tips.map((x, k) => <li key={k}>{x}</li>)}</ul>
    </article>
  ))
}

function Specs({ items, onDone }) {
  return items.map(d => (
    <article key={d.id} className="it-spec">
      <h3 className="it-mail-title">{d.title}</h3>
      <pre className="it-body jp" lang="ja">{d.spec}</pre>
      <Check task={d} questions={d.questions} onDone={onDone} />
    </article>
  ))
}

function Unit({ id, onBack }) {
  const { lang } = useT(); const s = S[lang] || S.en
  const [u, setU] = useState(null)
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('story')
  useEffect(() => { api.itUnit(id).then(setU).catch(e => setErr(e.message)); window.scrollTo(0, 0) }, [id])
  if (err) return <div className="empty">{err}</div>
  if (!u) return <div className="loading jp"><Art id="loading" size={100} />{s.loading}</div>
  const tabs = [['story', s.story, u.missions.length], ['words', s.words, u.vocab.length], ['phrases', s.phrases, u.expressions.length],
                ['emails', s.emails, u.templates.length], ['specs', s.specs, u.drills.length]].filter(t => t[2])
  return (
    <div className="screen">
      <button className="btn-text it-backlink" onClick={onBack}>‹ {s.all}</button>
      <h1 className="it-title jp" lang="ja">{u.unit.title}</h1>
      <p className="it-sub">{u.unit.title_en}</p>
      <p className="note">{u.unit.goal}</p>
      <div className="seg scroll it-tabs" role="tablist">
        {tabs.map(([k, label]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}
      </div>
      {tab === 'story' && u.missions.map(m => <Story key={m.id} m={m} />)}
      {tab === 'words' && <Words items={u.vocab} onAdded={vid => setU(x => ({ ...x, vocab: x.vocab.map(v => v.id === vid ? { ...v, added: true } : v) }))} />}
      {tab === 'phrases' && <Phrases items={u.expressions} />}
      {tab === 'emails' && <Emails items={u.templates} />}
      {tab === 'specs' && <Specs items={u.drills} />}
    </div>
  )
}

export default function ITTab() {
  const { lang, num } = useT(); const s = S[lang] || S.en
  const [o, setO] = useState(null)
  const [err, setErr] = useState(null)
  const [unit, setUnit] = useState(null)
  const load = () => api.it().then(setO).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  if (unit) return <Unit id={unit} onBack={() => { setUnit(null); load(); window.scrollTo(0, 0) }} />
  if (err) return <div className="empty">{err}</div>
  if (!o) return <div className="loading jp"><Art id="loading" size={100} />{s.loading}</div>
  const total = o.counts.missions
  return (
    <div className="screen">
      <section className="it-hero">
        <h1 className="it-title jp" lang="ja">しごとの日本語・IT</h1>
        <p className="it-sub">{s.lede}</p>
        <div className="progress" aria-hidden="true"><div style={{ width: `${100 * o.missions_done / total}%` }} /></div>
        <p className="note">{s.done(num(o.missions_done), num(total))} · {s.counts(o.counts)}</p>
      </section>
      {[1, 2, 3].map(ch => (
        <section key={ch}>
          <h2 className="group-title">{s.chapters[ch - 1]}</h2>
          <ol className="it-units">
            {o.units.filter(u => u.chapter === ch).map(u => {
              const n = Number(u.id.slice(1)); const done = u.tasks && u.passed === u.tasks
              return (
                <li key={u.id}>
                  <button className={`step ${done ? 'is-done' : ''}`} onClick={() => setUnit(u.id)}>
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
