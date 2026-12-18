// Home: the study-buddy cat with today's plan, streak and exam chips, and the sections.
import { useT, meaningOf } from '../i18n'
import { Art, sceneFor } from '../art'
import CatSprite from '../CatSprite'
import Icon from '../Icon'
import SoundToggle from '../SoundToggle'
import RescueCard from '../badges/RescueCard'
import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import Guide, { guideSeen } from '../Guide'
import { AlphabetAsk, AlphabetCard } from '../kana/Ask'
import { AS } from '../kana/strings'
import Press from '../motion/Press'
import Town from '../home/Town'
import Tutor from '../home/Tutor'
import { HS } from '../home/strings'
import '../home/home.css'
import { testPreset, levelsBelow } from '../levels'

// Tap the cat: it purrs (or, after many taps, gets grumpy). Taps go to the server in batches.
// The day's moments that move (the morning stretch plays once and stays sitting up); the
// afternoon's season pictures stay still
const MOVING = { home_morning: 'stretch', home_lunch: 'desk', home_study: 'desk', home_evening: 'tea',
  home_night: 'sleep', done: 'books', offline: 'cable' }

function PetCat({ scene }) {
  const [react, setReact] = useState(null)
  const taps = useRef({ n: 0, total: 0, timer: null, back: null })
  function tap() {
    const s = taps.current
    s.n++; s.total++
    setReact(s.total >= 30 ? 'grumpy' : 'purr')
    clearTimeout(s.back); s.back = setTimeout(() => setReact(null), 900)
    clearTimeout(s.timer)
    const send = () => { while (s.n > 0) { const k = Math.min(10, s.n); s.n -= k; api.event('cat_tap', k) } }
    if (s.n >= 10) send(); else s.timer = setTimeout(send, 1200)
  }
  return (
    <button type="button" className={`pet-cat ${react ? 'is-' + react : ''}`} onClick={tap} aria-label="にゃ">
      {MOVING[scene] ? <CatSprite name={MOVING[scene]} once={scene === 'home_morning'} size={116} className="pet-scene" />
        : <Art id={scene} size={116} className="pet-scene" />}
      {react === 'purr' && <span className="pet-heart" aria-hidden="true">♥</span>}
      {react === 'grumpy' && <span className="pet-heart is-grumpy" aria-hidden="true">💢</span>}
    </button>
  )
}

// The first Home visit after the day's first study: the cat holds up a lantern for the kept
// streak. Once a day (remembered on this phone), and gone at a tap.
function StreakKept({ streak, s, num }) {
  const day = new Date().toDateString()
  const [show, setShow] = useState(() => {
    if (!streak?.studied_today || !streak.current) return false
    try { return localStorage.getItem('streakKept') !== day } catch { return false }   // no storage: it would show every visit
  })
  useEffect(() => { if (show) try { localStorage.setItem('streakKept', day) } catch { /* storage off */ } }, [show])
  if (!show) return null
  return (
    <button type="button" className="streak-kept" onClick={() => setShow(false)} role="status">
      <CatSprite name="lantern" size={72} />
      <span><b>{s.streakKept(streak.current, num(streak.current))}</b><small>{s.streakKeptSub}</small></span>
    </button>
  )
}

// Today's 3-step plan: the word of the day with the cat tutor, flashcards, a quick quiz.
// What to do next is never a guess; the quiz opens once the cards are done.
export function planSteps(me, todo) {
  const today = me?.today, home = me?.home
  if (!today || !home) return []
  const word = home.word
  const s1 = { id: 'word', go: 'tutor', done: !!word?.done }
  const s2 = { id: 'cards', go: 'review', done: todo === 0, n: todo }
  const s3 = { id: 'quiz', go: 'quiz', done: today.quizzes > 0, locked: !s2.done && today.quizzes === 0 }
  return [s1, s2, s3]
}

// Today's card: the three steps as a bar on top, the one Start button, and the first week's promise
// (or, after that week, what you know) underneath. Each part of the bar opens its step too.
function TodayCard({ me, todo, steps, onOpen, onStart, startLabel, startSub, startCount, extra }) {
  const { lang, num } = useT()
  const s = HS[lang]
  const home = me.home
  const next = steps.find(x => !x.done && !x.locked)?.id
  const label = { word: s.barWord, cards: todo ? s.barCards(num(todo)) : s.barCardsNone, quiz: s.barQuiz }
  const p = home.promise
  return (
    <section className="today-card" aria-label={s.planTitle}>
      <ol className="today-bar">
        {steps.map((x, i) => (
          <li key={x.id}>
            <button className={`tb-step ${x.done ? 'is-done' : ''} ${x.id === next ? 'is-next' : ''} ${x.locked ? 'is-locked' : ''}`}
              disabled={x.locked} onClick={() => onOpen(x.go)} aria-current={x.id === next ? 'step' : undefined}>
              <i aria-hidden="true" />
              <span>{x.done ? '✓ ' : `${num(i + 1)} · `}{label[x.id]}</span>
            </button>
          </li>
        ))}
      </ol>
      <Press className="btn today-go" onClick={onStart}>
        <span className="today-go-main">{startLabel}{startCount > 0 && <span className="count">{num(startCount)}</span>}</span>
        {startSub && <small className="today-go-sub" dir="auto">{startSub}</small>}
      </Press>
      {p ? <PromiseLine p={p} /> : home && (
        <p className="today-know">{home.kanji ? s.knowLine(num(home.known), num(home.kanji)) : home.known ? s.knowWords(num(home.known)) : s.knowFirst}</p>
      )}
      {extra}
    </section>
  )
}

// Level medals: the old third step, now under "More to learn"
function LevelStep({ me, onOpen }) {
  const { t } = useT()
  const lv = me?.levels
  if (!lv) return null
  const owned = lv.next ? (lv.path?.[lv.current] || []).length : 0
  function go() {
    onOpen('stats', null, { statsView: 'overview' })
  }
  return (
    <Tile glyph={<Icon name="trophy" size={22} />} cls="lv-tile" title={lv.next ? t('stepLevel', lv.next) : t('stepAllOpen')}
      sub={lv.next ? t('stepMedals', owned, lv.need) : ''} onClick={go} />
  )
}

// Picked N4 or higher at the start, but only lower levels are open: offer the jump-ahead test
function JumpCard({ me, onOpen }) {
  const { t } = useT()
  const goal = me?.home?.goal, L = me?.levels
  const key = `jumpLater:${goal}`
  const [later, setLater] = useState(() => { try { return !!localStorage.getItem(key) } catch { return false } })
  if (!goal || !L?.test || !/^N[1-4]$/.test(goal) || L.unlocked.includes(goal) || L.test.tried_today?.includes(goal) || later) return null
  function dismiss() { try { localStorage.setItem(key, '1') } catch { /* storage off */ } setLater(true) }
  return (
    <section className="today-card jump-card">
      <b>{t('jumpTitle', goal)}</b>
      <span className="muted">{t('jumpSub', goal, levelsBelow(goal))}</span>
      <div className="jump-row">
        <button className="btn" onClick={() => onOpen('quiz', { ...testPreset(goal), n: Date.now() })}>{t('testBtn', goal)}</button>
        <button className="btn-plain" onClick={dismiss}>{t('jumpLater')}</button>
      </div>
    </section>
  )
}

// The first week's promise as one line: day N of 7, a bar, and the count
function PromiseLine({ p }) {
  const { lang, num } = useT()
  const s = HS[lang]
  const kept = p.have >= p.need
  return (
    <div className={`today-promise ${kept ? 'is-kept' : ''}`}>
      <span>{kept ? s.promiseKept : s.promiseShort(num(p.day), num(p.days))}</span>
      <span className="promise-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * p.have) / p.need)}%` }} /></span>
      <b>{num(p.have)}/{num(p.need)}</b>
    </div>
  )
}

// One tile of "More to learn"
function Tile({ glyph, title, sub, onClick, cls = '', hot = false }) {
  return (
    <button className={`more-tile ${cls} ${hot ? 'is-next' : ''}`} onClick={onClick}>
      <span className="more-glyph" aria-hidden="true">{glyph}</span>
      <b>{title}</b>
      {sub && <span>{sub}</span>}
    </button>
  )
}

// What the cat says: the next step of today's plan, and how far along the day is
function bubbleFor(next, s, todo, num, steps) {
  const done = steps.filter(x => x.done).length
  const say = !next ? s.planGo : next.id === 'word' ? s.nextWord : next.id === 'cards' ? s.nextCards(todo ? num(todo) : 0) : s.nextQuiz
  return done ? `${s.doneOf(num(done), num(steps.length))} ${say}` : say
}

// "Share my progress": the bot sends a picture to your own chat, ready to forward
function ShareButton() {
  const { lang } = useT()
  const s = HS[lang]
  const [state, setState] = useState(null)        // null | 'busy' | 'sent' | 'failed'
  async function go() {
    setState('busy')
    try { await api.shareProgress(); setState('sent'); api.event('share', 'progress') } catch { setState('failed') }
  }
  if (state === 'sent') return <p className="share-note" role="status">{s.shared}</p>
  return (
    <>
      <button className="btn-plain share-btn" onClick={go} disabled={state === 'busy'}>{state === 'busy' ? s.sharing : s.share}</button>
      {state === 'failed' && <p className="share-note is-bad" role="alert">{s.shareFailed}</p>}
    </>
  )
}

function greeting(t) {
  const h = new Date().getHours()
  const [evening, morning, day] = t('greet')
  return h < 5 ? evening : h < 11 ? morning : h < 18 ? day : evening
}

function daysUntil(iso) {
  if (!iso) return null
  const d = Math.round((new Date(iso + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000)
  return d >= 0 ? d : null
}

export default function HomeScreen({ me, error, onOpen, onRescue, onReload }) {
  const { t, lang, num } = useT()
  const s = HS[lang]
  const name = me?.user?.first_name && me.user.first_name !== 'Dev' ? `、${me.user.first_name}` : ''
  const today = me?.today
  const home = me?.home
  const todo = today ? today.due + today.new : 0
  const streak = me?.streak
  const exam = daysUntil(me?.user?.exam_date)
  const [guide, setGuide] = useState(() => !guideSeen())      // first visit: how the app works
  const [tutor, setTutor] = useState(false)
  const kana = me?.kana
  const [asked, setAsked] = useState(false)                   // answered the alphabet question just now
  function choose(c) {
    setAsked(true)
    api.kanaChoice(c).then(onReload).catch(() => {})
    if (c === 'yes') onOpen('kana')
  }
  const open = p => (p === 'tutor' ? setTutor(true) : onOpen(p))

  let summary = t('loadingDay')
  if (error) summary = error === 'Open this app from Telegram.' ? t('openFromTelegram') : t('loadFailed', error)

  const steps = planSteps(me, todo)
  const next = steps.find(x => !x.done && !x.locked)
  const allDone = steps.length > 0 && steps.every(x => x.done)
  const firstKanji = allDone && home && !home.kanji          // day done and no kanji yet: the bonus is the first kanji lesson
  // The cat's moment follows the day: morning stretch, lunch, study, tea, sleep; all done; offline
  const scene = sceneFor(new Date().getHours(), { done: allDone, error: !!error })
  const word = home?.word

  return (
    <div className="screen home">
      <header className="home-head">
        <p className="home-date">{new Date().toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <div className="head-actions">
          <button className="icon-btn help-btn" onClick={() => setGuide(true)} aria-label={t('guideHelp')} title={t('guideHelp')}>?</button>
          <SoundToggle />
          <button className="icon-btn" onClick={() => onOpen('settings')} aria-label={t('titles.settings')}>
            <Icon name="gear" />
          </button>
        </div>
      </header>

      <div className="today-row">
        <h2 className="today-title">{s.today}</h2>
        <div className="today-chips">
          {streak && !me?.rewards?.rescue && (
            <span className={`pill pill-streak ${streak.studied_today ? 'is-lit' : ''}`} title={streak.current ? t('streakChip', streak.current) : t('streakStart')}>
              <Art id="icon_flame" size={18} />{s.days(num(streak.current || 0))}
            </span>
          )}
          {me?.rewards?.paw > 0 && (
            <button className="pill pill-paw" onClick={() => onOpen('stats', null, { statsView: 'badges' })}
              aria-label={t('pawChipLabel', me.rewards.paw)}>
              <Art id="icon_paw" size={18} />{s.pts(num(me.rewards.paw))}
            </button>
          )}
        </div>
      </div>

      <Town words={home?.town || []}>
        <div className="town-talk">
          <PetCat scene={scene} />
          <div className="bubble" role="status">
            <b className="jp" lang="ja" dir="ltr">{error ? t('buddyOops') : `${greeting(t)}${name}!`}</b>
            {error || !home ? summary : kana?.first ? s.nextKana : allDone ? s.planDone
              : bubbleFor(next, s, todo, num, steps)}
          </div>
        </div>
      </Town>

      {!me?.rewards?.rescue && <StreakKept key={streak?.studied_today ? 'lit' : 'off'} streak={streak} s={s} num={num} />}
      <RescueCard me={me} onStart={onRescue} onChanged={onReload} />

      {kana?.ask && !asked && <AlphabetAsk onYes={() => choose('yes')} onNo={() => choose('no')} />}
      {guide && me && !(kana?.ask && !asked) && <Guide onClose={() => setGuide(false)} />}

      {kana?.first ? (
        <>
          <Press className="btn today-go is-top" onClick={() => onOpen('kana')}>{AS[lang].homeGo}</Press>
          <h2 className="group-title">{s.nextTitle}</h2>
          <AlphabetCard status={kana} onGo={() => onOpen('kana')} />
        </>
      ) : steps.length > 0 && (
        <TodayCard me={me} todo={todo} steps={steps} onOpen={open}
          onStart={() => open(next ? next.go : me?.kanji?.due || firstKanji ? 'kanji' : 'quiz')}
          startLabel={next ? { word: s.goWord, cards: s.goCards, quiz: s.goQuiz }[next.id] : me?.kanji?.due ? s.goKanji(num(me.kanji.due)) : firstKanji ? s.goFirstKanji : s.quizAgain}
          startSub={next?.id === 'word' && word ? `${word.kanji} · ${meaningOf(word, lang).split(/[,،;]/)[0]}` : null}
          startCount={next?.id === 'cards' ? todo : 0}
          extra={allDone || (home?.promise && home.promise.have >= home.promise.need) ? <ShareButton /> : null} />
      )}
      {kana?.first && home?.promise && <section className="today-card"><PromiseLine p={home.promise} /></section>}
      {!kana?.first && <JumpCard me={me} onOpen={onOpen} />}

      {exam != null && (
        <div className="chips">
          <span className="chip c-sakura"><Icon name="flag" size={20} />{exam === 0 ? t('examToday') : t('examIn', exam)}</span>
        </div>
      )}

      <h2 className="group-title">{t('moreTitle')}</h2>
      <div className="more-grid">
        {!kana?.first && <Tile glyph={<span className="jp" lang="ja">あ</span>} cls="kana-tile" title={AS[lang].entry}
          sub={kana?.finished ? AS[lang].entryDone : AS[lang].entrySub} onClick={() => onOpen('kana')} />}
        <Tile glyph={<span className="jp" lang="ja">漢</span>} cls="kanji-tile" title={t('kanjiEntry')} hot={!!me?.kanji?.due}
          sub={me?.kanji?.due ? t('kanjiDue', me.kanji.due) : t('kanjiSub')} onClick={() => onOpen('kanji')} />
        {/* medals wait until the first week is over, unless the goal is above the open levels */}
        {(!home?.promise || (/^N[1-4]$/.test(home?.goal || '') && !me?.levels?.unlocked?.includes(home.goal))) && <LevelStep me={me} onOpen={onOpen} />}
        {me?.features?.it && <Tile glyph="IT" cls="it-tile" title={<span className="jp" lang="ja">しごとの日本語</span>} sub={t('itSub')} onClick={() => onOpen('it')} />}
        {me?.features?.admin && <Tile glyph={<Icon name="chart" size={20} />} cls="admin-tile" title="Dashboard" sub="Owner only" onClick={() => onOpen('admin')} />}
      </div>

      {tutor && word && <Tutor word={word} onClose={() => setTutor(false)} onDone={onReload}
        nextLabel={todo > 0 ? s.tutorNextCards : s.tutorNextQuiz}
        onReview={() => { setTutor(false); onOpen(todo > 0 ? 'review' : 'quiz') }} />}
    </div>
  )
}
