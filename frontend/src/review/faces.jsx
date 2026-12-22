// What a card of the review deck looks like, one entry per kind of item (backend/deck.py sends the kinds).
// FACES: cards you flip and grade yourself. Front and Back get { item, open }.
// Kanji cards ask their own questions instead (KanjiCard).
import { useEffect, useState } from 'react'
import { Example, LevelTag, wordSize } from '../levels'
import { useT, meaningOf, exampleOf } from '../i18n'
import WordVoice from '../WordVoice'
import AnimeButton from '../AnimeLines'
import { lookUp, wordLink } from '../lookup'
import Icon from '../Icon'
import Press from '../motion/Press'
import Question from '../kanji/Question'
import { KS } from '../kanji/strings'
import { play, preload } from '../kana/audio'
import Jp from '../grammar/Jp'
import { openPoint } from '../grammar/Point'
import { meaning, patternOf } from '../grammar/strings'
import { RS } from './strings'
import { Dialogue, Jp as Said, Kansai, Warning, phraseSize } from '../expressions/parts'
import { XS } from '../expressions/strings'
import '../kanji/kanji.css'
import './review.css'

export const useRS = () => { const { lang } = useT(); return RS[lang] || RS.en }

const gloss = (x, lang) => (lang === 'fa' && x.fa) || x.en || ''

// The items this card is tied to: a word's kanji, a kanji's words. Tap one to open its page.
export function Links({ item }) {
  const { lang } = useT()
  const s = useRS()
  if (!item.links?.length) return null
  const label = ln => (lang === 'fa' && ln.label_fa) || ln.label
  const open = ln => lookUp(ln.kind === 'kanji' ? { kind: 'kanji', ch: ln.label } : { kind: ln.kind === 'grammar' ? 'grammar' : 'word', id: ln.id, label: label(ln) })
  return (
    <div className="rv-links">
      <small>{s.links[item.kind]}</small>
      <div>
        {item.links.map(ln => (
          <button key={ln.id} type="button" className={`rv-link ${ln.in_cards ? 'is-mine' : ''}`}
            onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); open(ln) }}
            aria-label={`${label(ln)} · ${gloss(ln, lang)}${ln.in_cards ? ` · ${s.inCards}` : ''}`}>
            <b className="jp" lang="ja" dir="ltr">{label(ln)}</b><span dir="auto">{gloss(ln, lang).split(/[,،;؛]/)[0]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Words and IT words ─────────────────────────────────────────────────────────
function WordFront({ item, open }) {
  const w = item.word
  return (
    <>
      <div className="tango-meta"><LevelTag level={w.level} /></div>
      {open && w.reading && <div className="tango-reading is-top jp" lang="ja">{w.reading}</div>}
      <div className="tango-word" style={{ fontSize: wordSize(w.kanji) }}>{w.kanji}</div>
    </>
  )
}

function WordBack({ item, roma }) {
  const { t, lang } = useT()
  const w = item.word
  return (
    <>
      {roma && w.romaji && <span className="roma" style={{ textAlign: 'center' }}>{w.romaji}</span>}
      <div className="tango-meaning">{meaningOf(w, lang)}</div>
      {w.hint && lang === 'en' && <div className="tango-hint">{w.hint}</div>}
      <div className="tango-sounds">
        <WordVoice word={w} label={t('listen')} text={t('wordBtn')} />
        {w.example_jp && <WordVoice word={w} part="sentence" label={t('listenSentence')} text={t('sentenceBtn')} />}
        <AnimeButton word={w} />
        <button type="button" className="word-voice is-pill" aria-label={t('moreLabel')} {...wordLink(w)}>
          <Icon name="book" size={18} /><span>{t('moreBtn')}</span>
        </button>
      </div>
      {w.example_jp && (
        <>
          <p className="example-jp ex-line tango-ex" dir="ltr"><Example text={`「${w.example_jp}」`} target={w.example_target} />
            {roma && w.example_romaji && <span className="roma">{w.example_romaji}</span>}</p>
          <p className="example-en" dir="auto">{exampleOf(w, lang)}</p>
        </>
      )}
      <Links item={item} />
    </>
  )
}

// ── Kana ───────────────────────────────────────────────────────────────────────
function KanaFront({ item }) {
  const s = useRS()
  const k = item.kana
  useEffect(() => { preload([k.snd, k.wsnd]) }, [k])
  return (
    <>
      <div className="tango-meta"><span className="lv" style={{ '--lv': 'var(--KANA)' }}>{s.script[k.script]}</span></div>
      <div className="tango-word rv-kana" lang="ja">{k.k}</div>
    </>
  )
}

function KanaBack({ item }) {
  const { lang } = useT()
  const s = useRS()
  const k = item.kana
  const say = (e, id, text) => { e.stopPropagation(); play(id, text) }
  const hook = k.hook?.[lang] || k.note?.[lang]
  return (
    <>
      <div className="tango-meaning rv-sound" dir="auto">{lang === 'fa' && k.fa ? k.fa : k.r}</div>
      <div className="tango-sounds">
        {k.snd && <button type="button" className="word-voice is-pill" onClick={e => say(e, k.snd, k.k)}>
          <Icon name="sound" size={18} /><span>{s.sound}</span></button>}
        <button type="button" className="word-voice is-pill" onClick={e => say(e, k.wsnd, k.word.w)}>
          <Icon name="sound" size={18} /><span>{s.exampleWord}</span></button>
      </div>
      <p className="rv-kana-word"><span aria-hidden="true">{k.emoji}</span> <b className="jp" lang="ja">{k.word.w}</b> <span dir="auto">{k.word[lang] || k.word.en}</span></p>
      {hook && <p className="rv-hook" dir="auto"><b>{s.hook}</b> {hook}</p>}
      <Links item={item} />
    </>
  )
}

// ── Expressions ────────────────────────────────────────────────────────────────
function ExpressionFront({ item, open }) {
  const x = item.expression
  return (
    <>
      <div className="tango-meta"><LevelTag level={x.level} /></div>
      <div className="tango-word" style={{ fontSize: phraseSize(x.phrase) }}>{open ? <Said segs={x.ruby} /> : <span lang="ja">{x.phrase}</span>}</div>
    </>
  )
}

function ExpressionBack({ item }) {
  const { lang } = useT()
  const s = XS[lang] || XS.en
  const x = item.expression
  const mine = x[lang] || x.en
  return (
    <>
      <div className="tango-meaning" dir="auto">{mine.meaning}</div>
      <p className="x-when" dir="auto">{mine.when}</p>
      <div className="tango-sounds">
        <WordVoice word={x} label={s.hear} text={s.hear} />
        <WordVoice word={x} part="sentence" label={s.hearDialogue} text={s.hearDialogue} />
      </div>
      <Dialogue x={x} />
      <Kansai x={x} />
      <Warning x={x} />
    </>
  )
}

// ── Grammar: a sentence with the grammar left out, then filled in ──────────────
function GrammarFront({ item, open }) {
  const { lang } = useT()
  const { level, example } = item.grammar
  return (
    <>
      <div className="tango-meta"><LevelTag level={level} /></div>
      <div className="rv-sentence"><Jp segs={example.segs} blank={!open} /></div>
      <p className="example-en rv-tr" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{lang === 'fa' ? example.fa : example.en}</p>
    </>
  )
}

function GrammarBack({ item }) {
  const { t, lang } = useT()
  const p = item.grammar
  return (
    <>
      <div className="tango-meaning jp" lang="ja" dir="ltr">{patternOf(p, lang)}</div>
      <p className="rv-gloss" dir={lang === 'fa' ? 'rtl' : 'ltr'}>{meaning(p, lang)}</p>
      <div className="tango-sounds">
        <button type="button" className="word-voice is-pill" onPointerDown={e => e.stopPropagation()}
          onClick={e => { e.stopPropagation(); openPoint(p, lang) }}>
          <Icon name="book" size={18} /><span>{t('moreBtn')}</span>
        </button>
      </div>
      <Links item={item} />
    </>
  )
}

export const FACES = {
  expression: { Front: ExpressionFront, Back: ExpressionBack, prompt: s => s.sayExpression },
  word: { Front: WordFront, Back: WordBack },
  it: { Front: WordFront, Back: WordBack },
  kana: { Front: KanaFront, Back: KanaBack, prompt: s => s.sayKana },
  grammar: { Front: GrammarFront, Back: GrammarBack, prompt: s => s.sayGrammar },
}
export const canShow = item => item.kind === 'kanji' || !!FACES[item.kind]

// ── Kanji: its checks one after another (meaning, reading, a word, sometimes writing), then the result ──
const CHECK = { meaning: 'meaning', reading_word: 'reading', word: 'word', write: 'write' }

// onGrade(results) saves the answers and resolves to the server's result; onNext(result) moves on
export function KanjiCard({ item, onGrade, onNext }) {
  const { lang } = useT()
  const s = KS[lang] || KS.en
  const rs = useRS()
  const [at, setAt] = useState(0)
  const [results, setResults] = useState({})
  const [ok, setOk] = useState(null)            // null while the questions run
  const [saved, setSaved] = useState(null)
  const q = item.questions[at]
  const { info } = item

  function next() {
    if (at < item.questions.length - 1) { setAt(at + 1); return }
    const pass = Object.values(results).every(Boolean)
    window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.(pass ? 'success' : 'warning')
    setOk(pass)
    onGrade(results).then(setSaved).catch(() => { setAt(0); setResults({}); setOk(null) })     // not saved: ask it again
  }

  if (ok === null) return (
    <div className="rv-checks">
      <Question key={at} q={q} s={s} lang={lang} recall onAnswer={right => setResults(r => ({ ...r, [CHECK[q.type]]: right }))} onNext={next} />
    </div>
  )
  const title = saved?.became === 'mastered' ? s.becameMastered : saved?.became === 'locked' ? s.becameLocked : ok ? s.passed : rs.again
  return (
    <div className={`k-graded ${ok ? 'ok' : 'no'}`} role="status">
      <LevelTag level={info.level === 'Other' ? null : info.level} />
      <div className="k-big jp" lang="ja">{item.kanji}</div>
      <b>{title}</b>
      <p dir="auto">{(lang === 'fa' ? info.fa : info.kw)} · <span className="jp" lang="ja">{info.on.concat(info.kun).slice(0, 4).join('、')}</span></p>
      <p className="k-story-line" dir="ltr">{info.story}</p>
      <Links item={item} />
      <Press className="btn" disabled={!saved} onClick={() => onNext(saved)}>{saved ? rs.next : rs.saving}</Press>
    </div>
  )
}
