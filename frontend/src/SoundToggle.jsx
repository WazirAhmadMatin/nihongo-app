// Speaker button: background music on/off (remembered on this device).
import { useEffect, useState } from 'react'
import { music } from './music'
import { useT } from './i18n'
import Icon from './Icon'

export default function SoundToggle({ className = 'icon-btn' }) {
  const [on, setOn] = useState(music.isOn())
  const { t } = useT()
  useEffect(() => music.subscribe(setOn), [])
  return (
    <button className={className} onClick={() => music.toggle()} aria-pressed={on}
      aria-label={on ? t('musicOff') : t('musicOn')} title={on ? t('musicOff') : t('musicOn')}>
      <Icon name={on ? 'sound' : 'mute'} />
    </button>
  )
}
