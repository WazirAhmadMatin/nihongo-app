// A screen that couldn't load: the cat with the unplugged cable, what went wrong, and a button to try again.
import { useT } from './i18n'
import CatSprite from './CatSprite'

export default function LoadError({ message, onRetry, say = m => m }) {
  const { t, serverMsg } = useT()
  return (
    <div className="screen load-error" role="alert">
      <div className="empty"><CatSprite name="cable" size={110} />{say(serverMsg(message))}</div>
      <button className="btn-plain" onClick={onRetry}>{t('retry')}</button>
    </div>
  )
}
