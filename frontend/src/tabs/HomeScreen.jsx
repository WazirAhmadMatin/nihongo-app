// Home: the study-buddy cat with today's plan, streak and exam chips, and the sections.
import { useT } from '../i18n'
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

// Today's three steps, always in view: what to do next is never a guess
function TodaySteps({ me, todo, onOpen }) {
  const { t, num } = useT()
  const today = me?.today, lv = me?.levels, hearts = me?.hearts
  if (!today) return null
  const owned = lv?.next ? (lv.path?.[lv.current] || []).length : 0
  const steps = [
    { id: 'review', icon: 'cards', go: 'review', title: t('stepReview'), done: todo === 0,
      note: todo ? t('left', todo) : today.done ? t('stepDoneN', today.done) : t('stepNothing') },
    { id: 'quiz', icon: 'quiz', go: 'quiz', title: t('stepQuiz'), done: today.quizzes > 0,
      note: today.quizzes > 0 ? t('stepQuizDone', today.quizzes) : hearts ? t('stepHearts', hearts.hearts) : '' },
    { id: 'level', icon: 'trophy', go: 'stats', title: lv?.next ? t('stepLevel', lv.next) : t('stepAllOpen'), done: !lv?.next,
      note: lv?.next ? t('stepMedals', owned, lv.need) : '', medals: lv?.next ? [owned, lv.need] : null },
  ]
  const next = steps.find(s => !s.done)?.id
  function go(s) {
    if (s.go === 'stats') try { localStorage.setItem('statsView', 'overview') } catch { /* storage off */ }
    onOpen(s.go)
  }
  return (
    <ol className="today-steps" aria-label={t('todayTitle')}>
      {steps.map((s, i) => (
        <li key={s.id}>
          <button className={`step ${s.done ? 'is-done' : ''} ${s.id === next ? 'is-next' : ''}`} onClick={() => go(s)}>
            <span className="step-dot" aria-hidden="true">{s.done ? <Icon name="check" size={16} /> : num(i + 1)}</span>
            <span className="step-text"><b>{s.title}</b><span>{s.note}</span></span>
            {s.medals && <span className="step-medals" aria-hidden="true">
              {Array.from({ length: s.medals[1] }, (_, k) => <i key={k} className={k < s.medals[0] ? 'on' : ''} />)}
            </span>}
            {s.id === next ? <span className="step-go">{t('stepNext')}</span> : <Icon name="chev" size={18} className="step-chev" />}
          </button>
        </li>
      ))}
    </ol>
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
  const name = me?.user?.first_name && me.user.first_name !== 'Dev' ? `、${me.user.first_name}` : ''
  const today = me?.today
  const todo = today ? today.due + today.new : 0
  const streak = me?.streak
  const exam = daysUntil(me?.user?.exam_date)
  const [guide, setGuide] = useState(() => !guideSeen())      // first visit: how the app works
  const kana = me?.kana
  const [asked, setAsked] = useState(false)                   // answered the alphabet question just now
  function choose(c) {
    setAsked(true)
    api.kanaChoice(c).then(onReload).catch(() => {})
    if (c === 'yes') onOpen('kana')
  }

  let summary = t('loadingDay')
  if (error) summary = error === 'Open this app from Telegram.' ? t('openFromTelegram') : t('loadFailed', error)
  else if (today) summary = todo
    ? t('todayTodo', today.due || null, today.new || null)   // null, not 0: a formatted "0" would count as text
    : today.done ? t('doneToday', today.done) : t('nothingToReview')

  // The cat's moment follows the day: morning stretch, lunch, study, tea, sleep; all done; offline
  const scene = sceneFor(new Date().getHours(), { done: !!today && !todo && today.done > 0, error: !!error })
  const headline = error ? t('buddyOops') : todo || !today ? t('buddyGo') : today.done ? t('buddyDone') : t('buddyRest')

  return (
    <div className="screen">
      <header className="home-head">
        <div>
          <h1 className="greeting"><span className="jp" dir="ltr">{greeting(t)}{name}</span></h1>
        </div>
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

      <section className="buddy">
        <div className="buddy-top">
          <PetCat scene={scene} />
          <div className="bubble" role="status"><b>{headline}</b>{summary}</div>
        </div>
        {kana?.first ? (
          <button className="btn" onClick={() => onOpen('kana')}>{AS[lang].homeGo}</button>
        ) : todo || !today ? (
          <button className="btn" disabled={!todo} onClick={() => onOpen('review')}>
            {t('startReviewing')}{todo > 0 && <span className="count">{num(todo)}</span>}
          </button>
        ) : (
          <button className="btn" onClick={() => onOpen('quiz')}>{t('takeQuiz')}</button>
        )}
      </section>

      <RescueCard me={me} onStart={onRescue} onChanged={onReload} />

      {(streak || exam != null) && (
        <div className="chips">
          {streak && !me?.rewards?.rescue && (
            <span className={`chip c-sun ${streak.studied_today ? 'is-lit' : ''}`}>
              <Art id="icon_flame" size={20} />{streak.current ? t('streakChip', streak.current) : t('streakStart')}
            </span>
          )}
          {exam != null && (
            <span className="chip c-sakura"><Icon name="flag" size={20} />{exam === 0 ? t('examToday') : t('examIn', exam)}</span>
          )}
          {me?.rewards && (
            <button className="chip c-paw" onClick={() => { try { localStorage.setItem('statsView', 'badges') } catch { /* storage off */ } onOpen('stats') }} aria-label={t('pawChipLabel', me.rewards.paw)}>
              <Art id="icon_paw" size={20} />{num(me.rewards.paw)}
            </button>
          )}
        </div>
      )}

      {kana?.ask && !asked && <AlphabetAsk onYes={() => choose('yes')} onNo={() => choose('no')} />}
      {guide && me && !(kana?.ask && !asked) && <Guide onClose={() => setGuide(false)} />}

      <h2 className="group-title">{t('todayTitle')}</h2>
      {kana?.first ? <AlphabetCard status={kana} onGo={() => onOpen('kana')} /> : <TodaySteps me={me} todo={todo} onOpen={onOpen} />}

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
      {me?.features?.it && <>
        <button className="step it-entry" onClick={() => onOpen('it')}>
          <span className="step-dot it-entry-dot" aria-hidden="true">IT</span>
          <span className="step-text"><b className="jp" lang="ja">しごとの日本語</b><span>{t('itSub')}</span></span>
          <Icon name="chev" size={18} className="step-chev" />
        </button>
      </>}
    </div>
  )
}
