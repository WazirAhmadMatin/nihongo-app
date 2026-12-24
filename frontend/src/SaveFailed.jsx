// A finished lesson or quiz that couldn't be saved: what was done stays here, and one tap sends it again.
import { useT } from './i18n'
import CatSprite from './CatSprite'

export default function SaveFailed({ onRetry }) {
  const { t } = useT()
  return (
    <div className="empty" role="alert"><CatSprite name="cable" size={120} />{t('saveFailed')}
      <button className="btn" onClick={onRetry}>{t('retry')}</button></div>
  )
}
