// One kanji question (any type from backend/kanji.py), answered here, then feedback.
// onAnswer(correct) is called once; onNext() when the learner moves on.
// auto: speed rounds move on by themselves a moment after the answer (no feedback card).
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT, textDir } from '../i18n'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { glowRight, glowWrong, warmGlow } from '../fx/spark'
import { StrokeAnimator, TracePad } from './Strokes'

export function Mark({ text, ch }) {
  // the word with this kanji highlighted
  if (!ch || !text?.includes(ch)) return <>{text}</>
  const i = text.indexOf(ch)
  return <>{text.slice(0, i)}<mark>{ch}</mark>{text.slice(i + 1)}</>
}

const meaningOf = (w, lang) => (lang === 'fa' && w?.persian) || w?.english || ''
const hexOf = ch => ch.codePointAt(0).toString(16).padStart(5, '0')
const buzz = ok => window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(ok ? 'success' : 'error')

export default function Question({ q, s, lang, onAnswer, onNext, nextLabel, auto = false, recall = false }) {
  const { num } = useT()
  const [picked, setPicked] = useState(null)
  // recall first: for a choice question, the learner answers in their head before the choices show
  const choiceType = !['write', 'jlpt_write', 'build', 'match'].includes(q.type)
  const [hidden, setHidden] = useState(recall && choiceType)
  const [wrote, setWrote] = useState(null)       // { passed } once the writing is done
  const [built, setBuilt] = useState(null)       // true/false once a word is built or a board is matched
  const answered = picked != null || wrote != null || built != null
  const correct = picked != null ? picked === q.answer : wrote != null ? wrote.passed : built

  useEffect(() => {
    if (!auto || !answered) return
    const t = setTimeout(onNext, correct ? 450 : 1100)
    return () => clearTimeout(t)
  }, [auto, answered])          // eslint-disable-line react-hooks/exhaustive-deps

  function pick(i) {
    if (answered) return
    setPicked(i)
    const ok = i === q.answer
    buzz(ok)
    onAnswer?.(ok)
  }
  function written(r) { setWrote(r); onAnswer?.(r.passed) }
  function finished(ok) { setBuilt(ok); buzz(ok); onAnswer?.(ok) }

  const label = c => {
    if (q.type === 'meaning') return lang === 'fa' ? c.fa : c.en
    return typeof c === 'number' ? num(c) : String(c)
  }
  const jp = !['meaning', 'parts', 'stroke_count'].includes(q.type)
  const fa = q.type === 'meaning' && lang === 'fa'

  let prompt = s.q[q.type] || ''
  if (q.type === 'reading_kanji') prompt = s.q[`reading_kanji_${q.kind}`]
  const sentence = ['jlpt_reading', 'jlpt_writing', 'jlpt_write'].includes(q.type)
  const isWrite = q.type === 'write' || q.type === 'jlpt_write'
  const meaningLine = lang === 'fa' ? q.fa : q.en || q.kw

  let body
  if (isWrite) body = (
    <div className="k-q-write">
      {!wrote && <TracePad hex={q.hex} mode="memory" size={240} onDone={written} labels={{ again: s.again, pad: s.pad, giveUp: s.giveUp }} />}
      {wrote && (wrote.passed ? <div className="k-q-big jp" lang="ja">{q.kanji}</div> : <StrokeAnimator hex={q.hex} size={180} labels={s.anim} />)}
    </div>
  )
  else if (q.type === 'build') body = <Builder q={q} s={s} onDone={finished} />
  else if (q.type === 'match') body = <Match q={q} lang={lang} onDone={finished} />
  else if (hidden) body = (
    <div className="k-recall-gate">
      <p>{s.recallFirst}</p>
      <button className="btn k-recall-show" onClick={() => { setHidden(false); window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.() }}>{s.showChoices}</button>
    </div>
  )
  else body = (
    <div className={`k-choices-in choices ${q.type === 'look_alike' ? 'k-choices-big' : ''}`}>
      {q.choices.map((c, i) => (
        <QuizQuestionButton key={i} text={label(c)} jp={jp} fa={fa} disabled={answered}
          state={!answered ? 'idle' : i === q.answer ? (i === picked ? 'correct' : 'reveal') : i === picked ? 'wrong' : 'idle'}
          onClick={() => pick(i)} />
      ))}
    </div>
  )

  return (
    <div className="k-q">
      <p className="k-q-prompt" lang={sentence ? 'ja' : undefined}>{prompt}</p>

      {['meaning', 'reading_kanji', 'stroke_count'].includes(q.type) && <div className="k-q-big jp" lang="ja">{q.kanji}</div>}
      {['pick_kanji', 'parts', 'write', 'look_alike'].includes(q.type) && <div className="k-q-meaning" dir="auto">{meaningLine}</div>}
      {q.type === 'look_alike' && q.word && <div className="k-q-sub jp" lang="ja">{q.word.kanji.replace(q.kanji, '◯')}【{q.word.reading}】</div>}
      {q.type === 'reading_word' && <div className="k-q-word jp" lang="ja"><Mark text={q.word.kanji} ch={q.kanji} /></div>}
      {q.type === 'word' && <div className="k-q-meaning" dir="auto">{meaningOf(q.word, lang)}</div>}
      {q.type === 'fill' && <>
        <div className="k-q-word jp" lang="ja">{q.shown}</div>
        <div className="k-q-sub" dir={textDir(meaningOf(q.word, lang))}>{q.word.reading} · {meaningOf(q.word, lang)}</div>
      </>}
      {q.type === 'build' && <>
        <div className="k-q-meaning" dir="auto">{meaningOf(q.word, lang)}</div>
        <div className="k-q-sub jp" lang="ja">{q.word.reading}</div>
      </>}
      {sentence && <p className="k-q-sentence jp" lang="ja">{q.pre}<u>{q.target}</u>{q.post}</p>}

      {body}

      {answered && !auto && (
        <div className={`feedback k-feedback ${correct ? 'is-ok' : 'is-no'}`} role="status">
          <b className={correct ? 'ok' : 'no'}>{correct ? s.right : s.wrong}</b>{' '}
          {q.type !== 'match' && (q.word || q.kanji) && <span className="k-fb" dir={lang === 'fa' ? 'rtl' : 'auto'}>
            {q.word ? <span className="jp" lang="ja">{q.word.kanji}【{q.word.reading}】</span> : <span className="jp" lang="ja">{q.kanji}</span>}
            {' '}{q.word ? meaningOf(q.word, lang) : (lang === 'fa' ? q.fa : q.kw) || ''}
          </span>}
          {!correct && q.story && q.type !== 'match' && <div className="k-fb-story" dir="ltr">{q.story}</div>}
          <button className="btn quiz-continue" onClick={onNext}>{nextLabel || s.continue}</button>
        </div>
      )}
    </div>
  )
}

// Word builder: tap tiles in order; a wrong tile shakes and costs the round.
function Builder({ q, s, onDone }) {
  const [got, setGot] = useState([])             // indexes of tiles used
  const slots = useRef(null)
  useEffect(warmGlow, [])
  const [bad, setBad] = useState(null)
  const [over, setOver] = useState(false)
  function tap(i, tile) {
    if (over || got.includes(i)) return
    const want = q.target[got.length]
    if (q.tiles[i] !== want) {
      glowWrong(tile); setBad(i); setOver(true); onDone(false)
      return
    }
    const next = [...got, i]
    setGot(next)
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light')
    if (next.length === q.target.length) { glowRight(slots.current); setOver(true); onDone(true) }
  }
  const shown = over ? q.target : got.map(i => q.tiles[i])
  return (
    <div className="k-build">
      <div ref={slots} className="k-build-slots jp" lang="ja">
        {q.target.map((_, i) => <span key={i} className={`k-slot ${shown[i] ? 'is-full' : ''} ${over && bad != null ? 'is-shown' : ''}`}>{shown[i] || ''}</span>)}
      </div>
      <div className="k-build-tiles jp" lang="ja">
        {q.tiles.map((t, i) => (
          <button key={i} className={`k-tile ${got.includes(i) ? 'is-used' : ''} ${bad === i ? 'is-bad' : ''}`}
            disabled={over || got.includes(i)} onClick={e => tap(i, e.currentTarget)}>{t}</button>
        ))}
      </div>
      {!over && got.length > 0 && <button className="btn-text" onClick={() => setGot([])}>{s.again}</button>}
    </div>
  )
}

// Pairs: tap a kanji, then its meaning. Two wrong pairs end the board.
function Match({ q, lang, onDone }) {
  const [sel, setSel] = useState(null)
  const [done, setDone] = useState([])
  const [miss, setMiss] = useState(0)
  const [flash, setFlash] = useState(null)
  const [over, setOver] = useState(false)
  const left = useMemo(() => q.pairs.map(p => p.kanji), [q])
  const right = useMemo(() => q.order.map(k => q.pairs.find(p => p.kanji === k)), [q])
  useEffect(warmGlow, [])
  function tapRight(p, cell) {
    if (over || !sel || done.includes(p.kanji)) return
    if (p.kanji === sel) {
      const next = [...done, sel]
      setDone(next); setSel(null); glowRight(cell)
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light')
      if (next.length === left.length) { setOver(true); onDone(miss === 0) }
    } else {
      glowWrong(cell); setFlash(p.kanji); setTimeout(() => setFlash(null), 400)
      const m = miss + 1
      setMiss(m); setSel(null)
      if (m >= 2) { setOver(true); setDone(left); onDone(false) }
    }
  }
  return (
    <div className="k-match">
      <div className="k-match-col">
        {left.map(k => <button key={k} className={`k-mcell jp ${sel === k ? 'is-sel' : ''} ${done.includes(k) ? 'is-done' : ''}`} lang="ja"
          disabled={over || done.includes(k)} onClick={() => setSel(k)}>{k}</button>)}
      </div>
      <div className="k-match-col">
        {right.map(p => <button key={p.kanji} className={`k-mcell k-mmean ${done.includes(p.kanji) ? 'is-done' : ''} ${flash === p.kanji ? 'is-bad' : ''}`}
          dir="auto" disabled={over || done.includes(p.kanji)} onClick={e => tapRight(p, e.currentTarget)}>
          {lang === 'fa' ? p.fa : p.en}{over && <small className="jp" lang="ja"> {p.kanji}</small>}</button>)}
      </div>
    </div>
  )
}

export { hexOf }
