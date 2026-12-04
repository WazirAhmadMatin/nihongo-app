import { Row, Seg } from '../levels'
import { useT, LANGS } from '../i18n'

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

export default function HomeScreen({ me, error, onOpen }) {
  const { t, lang, setLang, fa } = useT()
  const name = me?.user?.first_name && me.user.first_name !== 'Dev' ? `、${me.user.first_name}` : ''
  const today = me?.today
  const todo = today ? today.due + today.new : 0
  const streak = me?.streak
  const exam = daysUntil(me?.user?.exam_date)

  let summary = t('loadingDay')
  if (error) summary = error === 'Open this app from Telegram.' ? t('openFromTelegram') : t('loadFailed', error)
  else if (today) summary = todo
    ? t('todayTodo', today.due, today.new)
    : today.done ? t('doneToday', today.done) : t('nothingToReview')

  const extras = []
  if (streak?.current) extras.push(t('streakLine', streak.current, streak.studied_today))
  if (exam != null) extras.push(exam === 0 ? t('examToday') : t('examIn', exam))

  return (
    <div className="screen">
      <h1 className="greeting"><span className="jp" dir="ltr">{greeting(t)}{name}</span></h1>
      <p className="lede">{summary}</p>

      <button className="btn" disabled={!todo} onClick={() => onOpen('review')}>
        {todo ? t('startReviewing') : t('allCaughtUp')}
      </button>
      {extras.length > 0 && <p className="note" style={{ textAlign: 'center' }}>{extras.join('. ')}.</p>}

      <h2 className="group-title">{t('practice')}</h2>
      <div className="group">
        <Row title={t('titles.quiz')} sub={t('quizSub')} onClick={() => onOpen('quiz')} />
        <Row title={t('titles.words')} sub={t('wordsSub')} onClick={() => onOpen('words')} />
      </div>

      <h2 className="group-title">{t('you')}</h2>
      <div className="group">
        <Row title={t('titles.stats')} sub={t('statsSub')} onClick={() => onOpen('stats')} />
        <Row title={t('titles.settings')} sub={t('settingsSub')} onClick={() => onOpen('settings')} />
      </div>

      <h2 className="group-title">{fa ? 'زبان / Language' : 'Language / زبان'}</h2>
      <Seg options={Object.keys(LANGS)} value={lang} onChange={setLang} label={l => LANGS[l]} />
    </div>
  )
}
