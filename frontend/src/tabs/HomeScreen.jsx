// Home: the study-buddy cat with today's plan, streak and exam chips, and the sections.
import { useT, meaningOf } from '../i18n'
import { Art, sceneFor } from '../art'
import CatClip from '../CatClip'
import Icon from '../Icon'
import SoundToggle from '../SoundToggle'
import RescueCard from '../badges/RescueCard'
import { useRef, useState } from 'react'
import { api } from '../api'
import Guide, { guideSeen } from '../Guide'
import { AlphabetAsk, AlphabetCard } from '../kana/Ask'
import { AS } from '../kana/strings'
import Press from '../motion/Press'
import Town from '../home/Town'
import Tutor from '../home/Tutor'
import { HS } from '../home/strings'
import '../home/home.css'

// Tap the cat: it purrs (or, after many taps, gets grumpy). Taps go to the server in batches.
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
      {scene === 'home_lunch' || scene === 'home_study'           // study time: the cat at its desk, moving
        ? <CatClip name="cat_desk" size={116} className="pet-scene" />
        : <Art id={scene} size={116} className="pet-scene" />}
      {react === 'purr' && <span className="pet-heart" aria-hidden="true">♥</span>}
      {react === 'grumpy' && <span className="pet-heart is-grumpy" aria-hidden="true">💢</span>}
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

function TodayPlan({ me, todo, onOpen, steps }) {
  const { lang, num } = useT()
  const s = HS[lang]
  const next = steps.find(x => !x.done && !x.locked)?.id
  const title = { word: s.step1(me.home.word?.kanji || '', me.home.word ? meaningOf(me.home.word, lang).split(/[,،;]/)[0] : ''), cards: s.step2(todo ? num(todo) : 0), quiz: s.step3 }
  const note = x => x.done ? s.stCompleted : x.locked ? s.stLocked : x.id === next ? s.stInProgress
    : x.id === 'cards' && !todo ? s.stNothingDue : s.stReady
  return (
    <ol className="plan" aria-label={s.planTitle}>
      {steps.map((x, i) => (
        <li key={x.id}>
          <button className={`plan-step ${x.done ? 'is-done' : ''} ${x.locked ? 'is-locked' : ''} ${x.id === next ? 'is-next' : ''}`}
            disabled={x.locked} onClick={() => onOpen(x.go)}>
            <span className="plan-n">{num(i + 1)}.</span>
            <span className="plan-text"><b dir="auto">{title[x.id]}</b><small>{note(x)}</small></span>
            <span className="plan-mark" aria-hidden="true">
              {x.done ? <Icon name="check" size={22} /> : x.locked ? <Icon name="lock" size={20} /> : <Icon name="play" size={18} />}
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}

// Level medals: the old third step, now under "More to learn"
function LevelStep({ me, onOpen }) {
  const { t } = useT()
  const lv = me?.levels
  if (!lv) return null
  const owned = lv.next ? (lv.path?.[lv.current] || []).length : 0
  function go() {
    try { localStorage.setItem('statsView', 'overview') } catch { /* storage off */ }
    onOpen('stats')
  }
  return (
    <button className="step" onClick={go}>
      <span className="step-dot" aria-hidden="true"><Icon name="trophy" size={16} /></span>
      <span className="step-text"><b>{lv.next ? t('stepLevel', lv.next) : t('stepAllOpen')}</b><span>{lv.next ? t('stepMedals', owned, lv.need) : ''}</span></span>
      {lv.next && <span className="step-medals" aria-hidden="true">
        {Array.from({ length: lv.need }, (_, k) => <i key={k} className={k < owned ? 'on' : ''} />)}
      </span>}
      <Icon name="chev" size={18} className="step-chev" />
    </button>
  )
}

// What the cat says: the next step of today's plan, and how far along the day is
function bubbleFor(next, s, word, todo, num, steps) {
  const done = steps.filter(x => x.done).length
  const say = !next ? s.planGo : next.id === 'word' ? s.nextWord(word?.kanji || '') : next.id === 'cards' ? s.nextCards(todo ? num(todo) : 0) : s.nextQuiz
  return done ? `${s.doneOf(num(done), num(steps.length))} ${say}` : say
}

// The first week's promise: day N of 7 and the progress toward it, with a share button once kept
function PromiseCard({ p, onShare }) {
  const { lang, num } = useT()
  const s = HS[lang]
  const kept = p.have >= p.need
  return (
    <section className={`promise ${kept ? 'is-kept' : ''}`}>
      <div className="promise-head"><b>{kept ? s.promiseKept : s.promise}</b><small>{s.promiseDay(num(p.day), num(p.days))}</small></div>
      <div className="promise-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * p.have) / p.need)}%` }} /></div>
      <small className="promise-what">{p.kind === 'kana' ? s.promiseKana(num(p.have), num(p.need)) : s.promiseWords(num(p.have), num(p.need))}</small>
      {kept && onShare}
    </section>
  )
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
  const { t, lang, setLang, num } = useT()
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
          <button className="icon-btn" onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')}
            aria-label={t('language')} title={t('language')}>{lang === 'fa' ? 'EN' : 'فا'}</button>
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
            <button className="pill pill-paw" onClick={() => { try { localStorage.setItem('statsView', 'badges') } catch { /* storage off */ } onOpen('stats') }}
              aria-label={t('pawChipLabel', me.rewards.paw)}>
              <Art id="icon_paw" size={18} />{s.pts(num(me.rewards.paw))}
            </button>
          )}
        </div>
      </div>
      {home && <p className="know-line">{home.kanji ? s.knowLine(num(home.known), num(home.kanji)) : home.known ? s.knowWords(num(home.known)) : s.knowFirst}</p>}

      <Town words={home?.town || []}>
        <div className="town-talk">
          <PetCat scene={scene} />
          <div className="bubble" role="status">
            <b className="jp" lang="ja" dir="ltr">{error ? t('buddyOops') : `${greeting(t)}${name}!`}</b>
            {error || !home ? summary : kana?.first ? s.nextKana : allDone ? s.planDone
              : bubbleFor(next, s, word, todo, num, steps)}
          </div>
        </div>
      </Town>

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
        <>
          {/* the one button first, right under the cat, so it is on screen without scrolling */}
          <Press className="btn today-go is-top" onClick={() => open(next ? next.go : me?.kanji?.due || firstKanji ? 'kanji' : 'quiz')}>
            {next ? { word: s.goWord, cards: s.goCards, quiz: s.goQuiz }[next.id] : me?.kanji?.due ? s.goKanji(num(me.kanji.due)) : firstKanji ? s.goFirstKanji : s.quizAgain}
            {next?.id === 'cards' && todo > 0 && <span className="count">{num(todo)}</span>}
          </Press>
          {allDone && !(home?.promise && home.promise.have >= home.promise.need) && <ShareButton />}   {/* a kept promise shows it in its card */}
          {home?.promise && <PromiseCard p={home.promise} onShare={<ShareButton />} />}
          <h2 className="group-title">{s.planTitle}</h2>
          <TodayPlan me={me} todo={todo} onOpen={open} steps={steps} />
        </>
      )}
      {kana?.first && home?.promise && <PromiseCard p={home.promise} onShare={<ShareButton />} />}

      {exam != null && (
        <div className="chips">
          <span className="chip c-sakura"><Icon name="flag" size={20} />{exam === 0 ? t('examToday') : t('examIn', exam)}</span>
        </div>
      )}

      <h2 className="group-title">{t('moreTitle')}</h2>
      {!kana?.first && <button className="step kana-entry" onClick={() => onOpen('kana')}>
        <span className="step-dot kana-entry-dot jp" lang="ja" aria-hidden="true">あ</span>
        <span className="step-text"><b>{AS[lang].entry}</b><span>{kana?.finished ? AS[lang].entryDone : AS[lang].entrySub}</span></span>
        <Icon name="chev" size={18} className="step-chev" />
      </button>}
      <button className={`step kanji-entry ${me?.kanji?.due ? 'is-next' : ''}`} onClick={() => onOpen('kanji')}>
        <span className="step-dot kanji-entry-dot jp" lang="ja" aria-hidden="true">漢</span>
        <span className="step-text"><b>{t('kanjiEntry')}</b><span>{me?.kanji?.due ? t('kanjiDue', me.kanji.due) : t('kanjiSub')}</span></span>
        <Icon name="chev" size={18} className="step-chev" />
      </button>
      {!home?.promise && <LevelStep me={me} onOpen={onOpen} />}       {/* medals wait until the first week is over */}
      {me?.features?.it && <>
        <button className="step it-entry" onClick={() => onOpen('it')}>
          <span className="step-dot it-entry-dot" aria-hidden="true">IT</span>
          <span className="step-text"><b className="jp" lang="ja">しごとの日本語</b><span>{t('itSub')}</span></span>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
      </>}
      {me?.features?.admin && (
        <button className="step admin-entry" onClick={() => onOpen('admin')}>
          <span className="step-dot admin-entry-dot" aria-hidden="true"><Icon name="chart" size={18} /></span>
          <span className="step-text"><b>Dashboard</b><span>Owner only: users, retention, hardest words</span></span>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
      )}

      {tutor && word && <Tutor word={word} onClose={() => setTutor(false)} onDone={onReload}
        nextLabel={todo > 0 ? s.tutorNextCards : s.tutorNextQuiz}
        onReview={() => { setTutor(false); onOpen(todo > 0 ? 'review' : 'quiz') }} />}
    </div>
  )
}
