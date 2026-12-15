// One kanji question (any type from backend/kanji.py), answered here, then feedback.
// onAnswer(correct) is called once; onNext() when the learner moves on.
import { useState } from 'react'
import QuizQuestionButton from '../quiz/QuizQuestionButton'
import { TracePad } from './Strokes'

export function Mark({ text, ch }) {
  // the word with this kanji highlighted
  if (!ch || !text?.includes(ch)) return <>{text}</>
  const i = text.indexOf(ch)
  return <>{text.slice(0, i)}<mark>{ch}</mark>{text.slice(i + 1)}</>
}

const meaningOf = (w, lang) => (lang === 'fa' && w?.persian) || w?.english || ''

export default function Question({ q, s, lang, onAnswer, onNext, nextLabel }) {
  const [picked, setPicked] = useState(null)
  const [wrote, setWrote] = useState(null)       // { passed } once the writing is done
  const answered = picked != null || wrote != null
  const correct = picked != null ? picked === q.answer : wrote?.passed

  function pick(i) {
    if (answered) return
    setPicked(i)
    const ok = i === q.answer
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(ok ? 'success' : 'error')
    onAnswer?.(ok)
  }
  function written(r) {
    setWrote(r)
    onAnswer?.(r.passed)
  }

  const label = c => {
    if (q.type === 'meaning') return lang === 'fa' ? c.fa : c.en
    return String(c)
  }
  const jp = !['meaning', 'parts', 'stroke_count'].includes(q.type)
  const fa = q.type === 'meaning' && lang === 'fa'

  let prompt = s.q[q.type] || ''
  if (q.type === 'reading_kanji') prompt = s.q[`reading_kanji_${q.kind}`]
  const sentence = ['jlpt_reading', 'jlpt_writing', 'jlpt_write'].includes(q.type)
  const isWrite = q.type === 'write' || q.type === 'jlpt_write'

  return (
    <div className="k-q">
      <p className="k-q-prompt" lang={sentence ? 'ja' : undefined}>{prompt}</p>

      {['meaning', 'reading_kanji', 'stroke_count'].includes(q.type) && <div className="k-q-big jp" lang="ja">{q.kanji}</div>}
      {(q.type === 'pick_kanji' || q.type === 'parts' || q.type === 'write') &&
        <div className="k-q-meaning" dir="auto">{lang === 'fa' ? q.fa : q.en || q.kw}</div>}
      {q.type === 'reading_word' && <div className="k-q-word jp" lang="ja"><Mark text={q.word.kanji} ch={q.kanji} /></div>}
      {q.type === 'word' && <div className="k-q-meaning" dir="auto">{meaningOf(q.word, lang)}</div>}
      {q.type === 'fill' && <>
        <div className="k-q-word jp" lang="ja">{q.shown}</div>
        <div className="k-q-sub" dir="auto">{q.word.reading} · {meaningOf(q.word, lang)}</div>
      </>}
      {sentence && <p className="k-q-sentence jp" lang="ja">{q.pre}<u>{q.target}</u>{q.post}</p>}

      {isWrite ? (
        <div className="k-q-write">
          {!wrote && <TracePad hex={q.hex} mode="memory" size={240} onDone={written} labels={{ again: s.again, pad: s.pad }} />}
          {wrote && <div className="k-q-big jp" lang="ja">{q.kanji}</div>}
        </div>
      ) : (
        <div className="choices">
          {q.choices.map((c, i) => (
            <QuizQuestionButton key={i} text={label(c)} jp={jp} fa={fa} disabled={answered}
              state={!answered ? 'idle' : i === q.answer ? (i === picked ? 'correct' : 'reveal') : i === picked ? 'wrong' : 'idle'}
              onClick={() => pick(i)} />
          ))}
        </div>
      )}

      {answered && (
        <div className={`feedback ${correct ? 'is-ok' : 'is-no'}`} role="status">
          <b className={correct ? 'ok' : 'no'}>{correct ? s.right : s.wrong}</b>{' '}
          {(q.word || q.kanji) && <span className="k-fb" dir="auto">
            {q.word ? <span className="jp" lang="ja">{q.word.kanji}【{q.word.reading}】</span> : <span className="jp" lang="ja">{q.kanji}</span>}
            {' '}{q.word ? meaningOf(q.word, lang) : ''}
          </span>}
          {!correct && q.story && <div className="k-fb-story">{q.story}</div>}
          <button className="btn quiz-continue" onClick={onNext}>{nextLabel || s.continue}</button>
        </div>
      )}
    </div>
  )
}
