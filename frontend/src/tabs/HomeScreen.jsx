// Home: the study-buddy cat with today's plan, streak and exam chips, and the sections.
import { useT } from '../i18n'
import { CatFace } from '../quiz/Cat'
import Icon from '../Icon'
import SoundToggle from '../SoundToggle'
import RescueCard from '../badges/RescueCard'
import { Glyph } from '../badges/BadgeArt'
import { useRef, useState } from 'react'
import { api } from '../api'

// Tap the cat: it purrs (or, after many taps, gets grumpy). Taps go to the server in batches.
function PetCat({ mood }) {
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
      <CatFace mood={react === 'grumpy' ? 'unsure' : react === 'purr' ? 'proud' : mood} size={104} />
      {react === 'purr' && <span className="pet-heart" aria-hidden="true">♥</span>}
      {react === 'grumpy' && <span className="pet-heart is-grumpy" aria-hidden="true">💢</span>}
    </button>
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

  let summary = t('loadingDay')
  if (error) summary = error === 'Open this app from Telegram.' ? t('openFromTelegram') : t('loadFailed', error)
  else if (today) summary = todo
    ? t('todayTodo', today.due || null, today.new || null)   // null, not 0: a formatted "0" would count as text
    : today.done ? t('doneToday', today.done) : t('nothingToReview')

  // The cat's mood follows the day
  const mood = error ? 'unsure' : !today ? 'hello' : todo ? 'hello' : today.done ? 'proud' : 'sleep'
  const headline = error ? t('buddyOops') : todo || !today ? t('buddyGo') : today.done ? t('buddyDone') : t('buddyRest')

  return (
    <div className="screen">
      <header className="home-head">
        <div>
          <h1 className="greeting"><span className="jp" dir="ltr">{greeting(t)}{name}</span></h1>
        </div>
        <div className="head-actions">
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
          <PetCat mood={mood} />
          <div className="bubble" role="status"><b>{headline}</b>{summary}</div>
        </div>
        {todo || !today ? (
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
              <Icon name="flame" size={20} />{streak.current ? t('streakChip', streak.current) : t('streakStart')}
            </span>
          )}
          {exam != null && (
            <span className="chip c-sakura"><Icon name="flag" size={20} />{exam === 0 ? t('examToday') : t('examIn', exam)}</span>
          )}
          {me?.rewards && (
            <button className="chip c-paw" onClick={() => onOpen('stats')} aria-label={t('pawChipLabel', me.rewards.paw)}>
              <Glyph id="paw_points" size={20} />{num(me.rewards.paw)}
            </button>
          )}
        </div>
      )}

      <h2 className="group-title">{t('practice')}</h2>
      <div className="tiles">
        <button className="tile t-sakura" onClick={() => onOpen('quiz')}>
          <span className="tile-icon"><Icon name="quiz" size={24} /></span>
          <div><b>{t('titles.quiz')}</b><span>{t('quizSub')}</span></div>
        </button>
        <button className="tile t-mint" onClick={() => onOpen('words')}>
          <span className="tile-icon"><Icon name="book" size={24} /></span>
          <div><b>{t('titles.words')}</b><span>{t('wordsSub')}</span></div>
        </button>
        <button className="tile t-sky wide" onClick={() => onOpen('stats')}>
          <span className="tile-icon"><Icon name="chart" size={24} /></span>
          <div><b>{t('titles.stats')}</b><span>{t('statsSub')}</span></div>
        </button>
      </div>
    </div>
  )
}
