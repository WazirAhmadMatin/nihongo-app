import { useEffect, useRef, useState } from 'react'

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
      const bg = dark ? '#121519' : '#f3f6f6'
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
    // a downward swipe while answering shouldn't close the app
    const tg = window.Telegram?.WebApp
    try { if (on) tg?.disableVerticalSwipes?.() } catch { /* older Telegram */ }
    return () => {
      document.body.classList.remove('focus')
      try { if (on) tg?.enableVerticalSwipes?.() } catch { /* older Telegram */ }
    }
  }, [on])
}

// While a lesson, quiz or test is running, leaving it (a tab, Telegram's back button, closing the app)
// asks first, so a stray tap never throws it away. Guards stack: a quiz inside a lesson keeps the
// lesson's guard once the quiz is over.
const guards = []
let closingOn = false
function syncClosing() {
  const want = guards.length > 0
  if (want === closingOn) return
  closingOn = want
  const tg = window.Telegram?.WebApp
  try { want ? tg?.enableClosingConfirmation?.() : tg?.disableClosingConfirmation?.() } catch { /* older Telegram */ }
}
export function useLeaveGuard(on, message) {
  useEffect(() => {
    if (!on) return
    const g = { message }
    guards.push(g); syncClosing()
    const onUnload = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      const i = guards.indexOf(g)
      if (i >= 0) guards.splice(i, 1)
      syncClosing()
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [on, message])
}

// Ask a yes/no question with Telegram's own dialog (the browser's outside Telegram)
export function askConfirm(msg, yes) {
  const tg = window.Telegram?.WebApp
  if (tg?.showConfirm && tg.initData) {
    try { return tg.showConfirm(msg, ok => { if (ok) yes() }) } catch { /* fall through */ }
  }
  if (window.confirm(msg)) yes()
}

// true while a lesson, quiz or test is unfinished
export const hasLeaveGuard = () => guards.length > 0

// Run go() now, or after the user confirms leaving a running lesson or quiz.
export function confirmLeave(go) {
  const g = guards[guards.length - 1]
  if (!g) return go()
  askConfirm(g.message, () => {
    guards.length = 0; syncClosing()    // confirmed: nothing on the way out asks again
    go()
  })
}

// What Telegram's back button does. A screen inside a section (a kanji lesson, an open sheet, an
// onboarding step) registers its own "back"; the newest one wins, and with none it goes Home.
// over: true for a sheet or card that lies over the screen (the screen under it, its header too, stays put).
const backs = []
const backListeners = new Set()
const pageBacks = () => backs.filter(b => !b.over).length
const backChanged = () => backListeners.forEach(f => f({ all: backs.length, page: pageBacks() }))
// true while a sheet or card lies over the screen (its keyboard shortcuts wait)
export const isCovered = () => backs.some(b => b.over)
export function useBack(handler, on = true, { over = false } = {}) {
  const ref = useRef(handler)
  ref.current = handler
  useEffect(() => {
    if (!on) return
    const b = () => ref.current()
    b.over = over
    backs.push(b); backChanged()
    return () => { const i = backs.lastIndexOf(b); if (i >= 0) backs.splice(i, 1); backChanged() }
  }, [on])
}
// true when a screen handled it
export function goBack() {
  const b = backs[backs.length - 1]
  if (!b) return false
  b()
  return true
}
// { all: every back step waiting, page: without the sheets lying over the screen }
export function useBackDepth() {
  const [n, setN] = useState({ all: backs.length, page: pageBacks() })
  useEffect(() => { backListeners.add(setN); setN({ all: backs.length, page: pageBacks() }); return () => backListeners.delete(setN) }, [])
  return n
}

// Move to another main screen from anywhere (App listens): goes through the same leave check as a tab tap
// intent: what the new screen shows first, e.g. { kanjiPractice: '日' } (kept in visit.js)
export function navigate(path, preset = null, intent = null) {
  window.dispatchEvent(new CustomEvent('nav', { detail: { path, preset, intent } }))
}
