// Expressions: what people really say, in short sets. A set is a handful of cards (the phrase, when to say
// it, a short dialogue with voices), then one question each; its expressions then join the review deck.
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { useT } from '../i18n'
import { LevelTag, useMe } from '../levels'
import { useBack, useFocus, useLeaveGuard, confirmLeave } from '../hooks/useTelegram'
import { Art } from '../art'
import Icon from '../Icon'
import Loading from '../Loading'
import CatSprite from '../CatSprite'
import WordVoice, { CAN, play, stopVoice } from '../WordVoice'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { Confetti } from '../quiz/Reveal'
import { Dialogue, Jp, Kansai, Warning, phraseSize } from '../expressions/parts'
import { XS } from '../expressions/strings'
import '../kanji/kanji.css'
import '../kana/kana.css'

const useS = () => { const { lang } = useT(); return XS[lang] || XS.en }
const haptic = kind => {
  const h = window.Telegram?.WebApp?.HapticFeedback
  try { kind === 'tick' ? h?.selectionChanged?.() : h?.notificationOccurred?.(kind) } catch { /* outside Telegram */ }
}

export default function ExpressionsTab() {
  const s = useS()
  const { reload } = useMe()
  const [o, setO] = useState(null)
  const [err, setErr] = useState(null)
  const [at, setAt] = useState(null)            // { id, n }: the set that is open; n restarts it
  const load = () => api.expressions().then(d => { setO(d); setErr(null) }).catch(e => setErr(e.message))
  useEffect(() => { load() }, [])
  const go = id => { setAt(a => ({ id, n: (a?.n || 0) + 1 })); window.scrollTo(0, 0) }
  const home = () => { stopVoice(); setAt(null); load(); reload?.(); window.scrollTo(0, 0) }
  useBack(() => confirmLeave(home), !!at)

  if (at) return <div className="screen kana-screen"><SetRun key={`${at.id}-${at.n}`} id={at.id} onDone={home} onOpen={go} /></div>
  if (err) return <div className="screen"><div className="empty"><CatSprite name="cable" size={120} />{err}
    <button className="btn" onClick={load}>{s.retry}</button></div></div>
  if (!o) return <div className="screen"><Loading className="loading jp" text={s.loading} /></div>
  return <div className="screen kana-screen"><Chapters o={o} go={go} /></div>
}

// ── The topics and their sets ──────────────────────────────────────────────────
function Chapters({ o, go }) {
  const s = useS()
  const { lang, num, ratio } = useT()
  const nextChapter = o.chapters.find(c => c.sets.some(x => x.id === o.next))
  const next = nextChapter?.sets.find(x => x.id === o.next)
  const [open, setOpen] = useState(nextChapter?.id || null)
  return (
    <div className="a-home">
      <section className="a-hero">
        <div className="a-hero-glyphs jp" lang="ja" aria-hidden="true"><span>話</span></div>
        <div className="a-hero-text">
          <p className="a-eyebrow">{next ? nextChapter.title[lang] : s.title}</p>
          <h1>{next ? next.title[lang] : s.allDone}</h1>
          {(!next || !o.done) && <p>{next ? s.lede : s.allDoneSub}</p>}
        </div>
        <div className="a-hero-bar"><div className="progress"><div className="progress-fill" style={{ width: `${(100 * o.done) / o.total}%` }} /></div>
          <span>{s.progress(ratio(o.done, o.total))}</span></div>
        {next && <button className="btn a-go" onClick={() => go(next.id)}>{s.start}</button>}
      </section>
      {o.learned > 0 && <p className="x-learned">{s.learned(num(o.learned), num(o.expressions))}</p>}

      <h2 className="group-title">{s.chapters}</h2>
      <div className="x-chapters">
        {o.chapters.map(c => (
          <section key={c.id} className={`x-chapter ${open === c.id ? 'is-open' : ''}`}>
            <button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
              <span className="x-glyph jp" lang="ja" aria-hidden="true">{c.glyph}</span>
              <span className="x-chapter-text"><b>{c.title[lang]}</b>
                <small>{s.setsDone(ratio(c.sets.filter(x => x.best != null).length, c.sets.length))}</small></span>
              <Icon name="chev" size={18} />
            </button>
            {open === c.id && <ol className="x-sets">
              {c.sets.map((x, i) => (
                <li key={x.id} className={`a-node is-${x.best != null ? 'done' : x.id === o.next ? 'here' : 'open'}`}>
                  <button onClick={() => go(x.id)}>
                    <span className="a-node-dot" aria-hidden="true">{x.best != null ? '✓' : num(i + 1)}</span>
                    <span className="a-node-text"><b>{x.title[lang]}</b><small><bdi className="jp" lang="ja">{x.first}</bdi></small></span>
                    <Icon name="chev" size={18} className="step-chev" />
                  </button>
                </li>
              ))}
            </ol>}
          </section>
        ))}
      </div>
    </div>
  )
}

// ── One set: cards, then the check ─────────────────────────────────────────────
function SetRun({ id, onDone, onOpen }) {
  const s = useS()
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  const [i, setI] = useState(0)
  const [phase, setPhase] = useState('learn')      // learn | check | saving | done
  const missed = useRef([])
  const [res, setRes] = useState(null)
  const load = () => { setErr(null); api.expressionSet(id).then(setD).catch(e => setErr(e.message)) }
  useEffect(() => { load(); return () => stopVoice() }, [id])   // eslint-disable-line react-hooks/exhaustive-deps
  useFocus(!!d && phase !== 'done')
  useLeaveGuard(!!d && phase !== 'done' && (i > 0 || phase !== 'learn'), s.leave)
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }) }, [i, phase])

  function save() {
    setPhase('saving'); setErr(null)
    api.expressionsFinish(id, missed.current).then(r => { setRes(r); setPhase('done'); haptic('success') }).catch(() => setErr(s.notSaved))
  }
  if (err) return <div className="empty" role="alert"><CatSprite name="cable" size={120} />{err}
    <button className="btn" onClick={phase === 'saving' ? save : load}>{s.retry}</button></div>
  if (!d || phase === 'saving') return <Loading className="loading jp" text={s.loading} />
  if (phase === 'done') return <Done d={d} res={res} missed={missed.current} onDone={onDone} onOpen={onOpen} />

  if (phase === 'check') {
    const q = d.questions[i]
    return (
      <div className="x-check">
        <Steps n={d.questions.length} i={i} title={s.check} />
        <Question key={i} q={q} x={d.items.find(x => x.id === q.id)} onAnswer={ok => { if (!ok) missed.current.push(q.id) }}
          onNext={() => { stopVoice(); if (i < d.questions.length - 1) setI(i + 1); else save() }} />
      </div>
    )
  }
  const last = i === d.items.length - 1
  return (
    <div className="k-lesson">
      <Steps n={d.items.length} i={i} onBack={i > 0 ? () => { stopVoice(); setI(i - 1) } : null} />
      <div key={i} className="k-stage"><Card x={d.items[i]} /></div>
      <div className="k-actionbar"><button className="btn" onClick={() => {
        stopVoice(); haptic('tick')
        if (last) { setPhase('check'); setI(0) } else setI(i + 1)
      }}>{last ? s.toCheck : s.next}</button></div>
    </div>
  )
}

function Steps({ n, i, onBack, title }) {
  const s = useS()
  const { ratio } = useT()
  return (
    <div className="k-lesson-top">
      {title ? <span className="k-lesson-of">{title}</span>
        : <button className="icon-btn small k-back" onClick={onBack || undefined} disabled={!onBack} aria-label={s.previous}>
            <Icon name="chev" size={18} className="x-back" /></button>}
      <div className="k-segs">{Array.from({ length: n }, (_, j) => <i key={j} className={j <= i ? 'on' : ''} />)}</div>
      <span className="k-lesson-of">{ratio(i + 1, n)}</span>
    </div>
  )
}

function Card({ x }) {
  const s = useS()
  const { lang } = useT()
  const mine = x[lang] || x.en
  // say the expression once when its card opens
  useEffect(() => {
    if (!CAN) return
    const t = setTimeout(() => play(x.id, 'word'), 350)
    return () => clearTimeout(t)
  }, [x.id])
  const forms = ['casual', 'polite', 'very_polite'].filter(k => x.forms[k])
  return (
    <section className="x-card">
      <div className="tango-meta x-meta"><LevelTag level={x.level} /></div>
      <h1 className="x-phrase" style={{ fontSize: phraseSize(x.phrase) }}><Jp segs={x.ruby} /></h1>
      <p className="x-meaning" dir="auto">{mine.meaning}</p>
      {x.casual && <span className="x-tag">{s.casual}</span>}
      <p className="x-when" dir="auto">{mine.when}</p>
      <div className="x-sounds">
        <WordVoice word={x} label={s.hear} text={s.hear} />
        <WordVoice word={x} part="sentence" label={s.hearDialogue} text={s.hearDialogue} />
      </div>
      <Dialogue x={x} />
      {forms.length > 0 && <dl className="x-forms">
        {forms.map(k => <div key={k}><dt>{s.forms[k]}</dt><dd className="jp" lang="ja" dir="ltr">{x.forms[k]}</dd></div>)}
      </dl>}
      <Kansai x={x} />
      <Warning x={x} />
    </section>
  )
}

function Question({ q, x, onAnswer, onNext }) {
  const s = useS()
  const { lang } = useT()
  const fa = lang === 'fa'
  const mine = x[lang] || x.en
  const [picked, setPicked] = useState(null)
  const answered = picked != null, ok = picked === q.answer
  const jp = q.type !== 'meaning'
  function pick(j) {
    if (answered) return
    setPicked(j)
    haptic(j === q.answer ? 'success' : 'error')
    onAnswer(j === q.answer)
    if (CAN) play(x.id, 'word')
  }
  return (
    <div className="k-q">
      <p className="k-q-prompt">{s.q[q.type]}</p>
      {q.type === 'gap' && <Dialogue x={x} gap={q.gap} filled={answered ? x.phrase.replace(/^〜|[〜…！？]+$/g, '') : null} translate={answered} />}
      {q.type === 'when' && <p className="x-situation" dir="auto">{mine.when}</p>}
      {q.type === 'meaning' && <p className="x-situation x-phrase" style={{ fontSize: phraseSize(x.phrase) }}><Jp segs={x.ruby} /></p>}
      <div className="choices x-choices">
        {q.choices.map((c, j) => (
          <QuizQuestionButton key={c.id} text={jp ? c.phrase : c[lang] || c.en} jp={jp} fa={!jp && fa} disabled={answered}
            state={!answered ? 'idle' : j === q.answer ? (ok ? 'correct' : 'reveal') : j === picked ? 'wrong' : 'idle'} onClick={() => pick(j)} />
        ))}
      </div>
      {answered && (
        <div className={`feedback k-feedback ${ok ? 'is-ok' : 'is-no'}`} role="status">
          <b className={ok ? 'ok' : 'no'}>{ok ? s.right : s.wrong}</b>{' '}
          <bdi className="jp" lang="ja">{x.phrase}</bdi> · <bdi>{mine.meaning}</bdi>
          <button className="btn quiz-continue" onClick={onNext}>{s.next}</button>
        </div>
      )}
    </div>
  )
}

function Done({ d, res, missed, onDone, onOpen }) {
  const s = useS()
  const { lang, num } = useT()
  return (
    <div className="k-done">
      <Confetti />
      <CatSprite name="dance" size={130} />
      <h2 className="it-title">{s.done}</h2>
      <p className="k-done-score">{s.score(num(res.correct), num(res.total))}</p>
      {res.paw_earned > 0 && <p className="paw-earned"><Art id="icon_paw" size={20} /> {s.paw(num(res.paw_earned))}</p>}
      {res.added > 0 && <p className="x-when">{s.toReview}{missed.length > 0 && ` ${s.missedToo}`}</p>}
      {d.next && <button className="btn" onClick={() => onOpen(d.next.id)}>{s.nextSet}: {d.next.title[lang]}</button>}
      <button className={d.next ? 'btn-text' : 'btn'} onClick={onDone}>{s.back}</button>
      <ul className="x-recap">
        {d.items.map(x => (
          <li key={x.id} className={missed.includes(x.id) ? 'is-missed' : ''}>
            <b className="jp" lang="ja" dir="ltr">{x.phrase}</b><span dir="auto">{(x[lang] || x.en).meaning}</span>
            <WordVoice word={x} label={s.hear} />
          </li>
        ))}
      </ul>
    </div>
  )
}
