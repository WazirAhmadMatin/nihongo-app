// Learn: every course in one place. On top the one lesson that comes next (the alphabet first, then the
// day's grammar and kanji lessons), then each course with how far you are (GET /learn; what is next: /me).
import { useEffect } from 'react'
import { api } from '../api'
import { saved, useSaved } from '../saved'
import { fontsFor } from '../fonts/ahead'
import { useT } from '../i18n'
import { useMe } from '../levels'
import { titleOf } from '../grammar/strings'
import { AS } from '../kana/strings'
import { LS } from '../home/strings'
import CatSprite from '../CatSprite'
import Icon from '../Icon'
import LoadError from '../LoadError'
import TabHead from '../TabHead'
import Press from '../motion/Press'

// Lessons opened from here end on their course's page (from: 'learn'), not on Today
const lesson = intent => ({ ...intent, from: 'learn' })

function nextLesson(me, s, lang) {
  const { kana, grammar: g, kanji: k } = me
  const inKana = kana?.next && kana.first
  const grammar = g?.next && { sprite: 'books', title: titleOf(g.next, lang), sub: `${s.grammar} · ${g.next.level}`, go: ['grammar', lesson({ grammarStart: g.next.id })] }
  const kanji = k?.lesson_open && { sprite: 'desk', title: s.kanjiNext, chars: k.next, sub: s.kanji, go: ['kanji', lesson({ kanjiStart: 'lesson' })] }
  if (inKana) return { sprite: 'wave', title: kana.next.title[lang], sub: s.kana, go: ['kana', lesson({ kanaStart: kana.next.id })] }
  if (grammar && !g.today) return grammar
  if (kanji && !k.lessons_today) return kanji
  return grammar || kanji || null
}

export default function LearnTab({ onOpen }) {
  const { lang, num } = useT()
  const { me } = useMe()
  const s = LS[lang]
  const { data: road, err, load } = useSaved('/learn', api.learn)
  // what the courses show first, asked for while the learner is choosing
  useEffect(() => {
    const ask = path => (saved(path, true) ? Promise.reject() : api.soon(path))
    ask('/grammar').then(o => fontsFor(o.levels.find(L => L.lessons.some(x => x.id === o.next))?.letter?.parts, 400)).catch(() => {})
    ask('/kanji').catch(() => {})
    if (me?.kanji?.lesson_open) api.soon('/kanji/lesson').catch(() => {})
    if (me?.kana && !me.kana.reads) ask('/kana').catch(() => {})
  }, [])
  const next = me && nextLesson(me, s, lang)
  const courses = [
    { id: 'grammar', glyph: '文', name: s.grammar, n: road?.grammar, have: road?.grammar.done, sub: r => s.lessons(r.grammar.level, num(r.grammar.done), num(r.grammar.total)) },
    { id: 'kanji', glyph: '漢', name: s.kanji, n: road?.kanji, have: road?.kanji.learned, sub: r => s.kanjiOf(r.level, num(r.kanji.learned), num(r.kanji.total)) },
    { id: 'kana', glyph: 'あ', name: s.kana, n: road?.kana, have: road?.kana.done, sub: r => s.lessonsOf(num(r.kana.done), num(r.kana.total)) },
    { id: 'review', intent: { reviewKinds: 'word,it' }, glyph: '語', name: s.words, n: road?.words, have: road?.words.known, sub: r => s.wordsOf(r.level, num(r.words.known), num(r.words.total)) },
  ]
  for (const c of courses) c.done = c.n?.total > 0 && c.have >= c.n.total
  if (me?.kana?.first) courses.unshift(...courses.splice(2, 1))        // still on the alphabet: it comes first
  else if (me?.kana?.reads) courses.splice(2, 1)                       // reads kana: the course moves to Settings
  return (
    <div className="screen learn">
      <TabHead title={s.title} />
      {next && (
        <section className="today-card learn-next">
          <small>{s.next}</small>
          <div className="learn-next-main">
            <CatSprite name={next.sprite} size={84} />
            <div><b>{next.title}</b>{next.chars && <span className="jp" lang="ja">{[...next.chars].join(' ')}</span>}<span>{next.sub}</span></div>
          </div>
          <Press className="btn" onClick={() => onOpen(next.go[0], null, next.go[1])}>{s.go}</Press>
        </section>
      )}
      {err && <LoadError message={err} onRetry={load} />}
      <h2 className="group-title">{s.all}</h2>
      {courses.map(c => (
        <button key={c.id} type="button" className={`course is-${c.id}`} onClick={() => onOpen(c.id, null, c.intent)}>
          <span className="course-glyph jp" lang="ja" aria-hidden="true">{c.glyph}</span>
          <span className="course-text">
            <b>{c.name}</b>
            <small>{road ? c.sub(road) : ' '}</small>
            {road && !c.done && <span className="course-bar" aria-hidden="true"><i style={{ width: `${c.n.total ? Math.round(100 * c.have / c.n.total) : 0}%` }} /></span>}
          </span>
          <Icon name={c.done ? 'check' : 'chev'} size={18} className={c.done ? 'course-done' : 'step-chev'} />
        </button>
      ))}
      {me?.features?.it && (
        <button type="button" className="course is-it" onClick={() => onOpen('it')}>
          <span className="course-glyph" aria-hidden="true">IT</span>
          <span className="course-text"><b className="jp" lang="ja">しごとの日本語</b><small>{s.itSub}</small></span>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
      )}
    </div>
  )
}
