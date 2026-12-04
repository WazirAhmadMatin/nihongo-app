import { useEffect, useState } from 'react'

// Telegram Mini App setup. Light or dark follows Telegram's colour scheme;
// in an ordinary browser we follow the system light/dark setting.
export function useTelegram() {
  const tg = window.Telegram?.WebApp
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = tg?.colorScheme ? tg.colorScheme === 'dark' : media.matches
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light')
      // Telegram's header and background match the app's own background (index.css --bg)
      const bg = dark ? '#15162b' : '#eef0ff'
      try { tg?.setHeaderColor?.(bg); tg?.setBackgroundColor?.(bg); tg?.setBottomBarColor?.(bg) } catch { /* older Telegram */ }
    }
    apply()
    if (tg) {
      tg.ready()
      tg.expand()
      tg.onEvent?.('themeChanged', apply)
    } else {
      media.addEventListener?.('change', apply)
    }
    setReady(true)
    return () => {
      tg?.offEvent?.('themeChanged', apply)
      media.removeEventListener?.('change', apply)
    }
  }, [])

  const userId = tg?.initDataUnsafe?.user?.id ?? 999999
  return { tg, userId, ready }
}

// While a quiz question or a review card is on screen, hide the tab bar so nothing is tapped by mistake.
export function useFocus(on) {
  useEffect(() => {
    document.body.classList.toggle('focus', !!on)
    return () => document.body.classList.remove('focus')
  }, [on])
}
