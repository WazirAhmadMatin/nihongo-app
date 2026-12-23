// Home screen: the streak rescue card (missed yesterday), or a gentle "at risk"
// note when today isn't done yet.
import { useT } from '../i18n'
import BadgeArt, { Glyph } from './BadgeArt'
import { RESCUE_NAMES, timerMode } from './badges'

const TRIPLE_MODES = ['meaning', 'reverse', 'reading']

// The quiz settings for the next challenge quiz
export function rescuePreset(rescue, level) {
  const mode = rescue.different_modes ? TRIPLE_MODES.find(m => !rescue.modes_done.includes(m)) || 'meaning' : 'meaning'
  return { mode, level, topic: null, missed: false, count: rescue.min_questions, retry: false, timeLimit: rescue.time_limit, rescue: true }
}

export function rescueTask(r, t, lang) {
  const mode = timerMode(r.time_limit, lang).name
  const parts = [t('rescueQuizzes', r.need, mode, r.min_questions, r.min_pct)]
  if (r.different_modes) parts.push(t('rescueModes'))
  if (r.needs_reviews) parts.push(t('rescueReviews'))
  return parts.join(' ')
}

export default function RescueCard({ me, onStart }) {
  const { t, lang } = useT()
  const r = me?.rewards?.rescue
  const streak = me?.streak

  if (!r) {
    if (!streak || !streak.current || streak.studied_today) return null
    // studied yesterday but not yet today
    return (
      <div className="risk" role="status">
        <span className="risk-flame" aria-hidden="true"><Glyph id="rescued" size={30} /></span>
        <div>
          <b>{t('streakRisk', streak.current)}</b>
          {me.rewards?.naps > 0 && <span>{t('napReady', me.rewards.naps)}</span>}
        </div>
      </div>
    )
  }

  const name = RESCUE_NAMES[r.tier]
  return (
    <section className={`rescue tier-${r.tier}`} aria-labelledby="rescue-title">
      <div className="rescue-top">
        <BadgeArt id="rescued" tier={r.tier === 'dragon' ? 'sakura' : 'gold'} size={64} />
        <div>
          <p className="rescue-kicker">{lang === 'fa' ? name.fa : name.en} · <span className="jp" lang="ja">{name.jp}</span></p>
          <h2 id="rescue-title" className="rescue-title">{t('rescueTitle', r.streak)}</h2>
        </div>
      </div>
      <p className="rescue-task">{t('rescueMissed')} {rescueTask(r, t, lang)}</p>
      <div className="rescue-steps" aria-label={t('rescueProgress', r.done, r.need)}>
        {Array.from({ length: r.need }, (_, i) => <span key={i} className={i < r.done ? 'on' : ''} />)}
        <span className="muted">{t('rescueProgress', r.done, r.need)}</span>
      </div>
      {r.needs_reviews && r.due > 0 && <p className="note">{t('rescueReviewsLeft', r.due)}</p>}
      <div className="rescue-actions">
        {r.done < r.need
          ? <button className="btn" onClick={() => onStart(rescuePreset(r, me.user.level))}>{t('startChallenge')}</button>
          : <button className="btn" onClick={() => onStart(null, 'review')}>{t('finishReviews')}</button>}
      </div>
    </section>
  )
}
