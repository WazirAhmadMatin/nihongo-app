import './polyfills'
import { scriptMissing } from './telegramFallback'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { LazyMotion, MotionConfig } from 'motion/react'
import App from './App.jsx'
import { reportError } from './api'
import { forget, tidy } from './saved'
import { isStaleChunk, reloadForUpdate } from './update'
import '@fontsource-variable/vazirmatn'
import '@fontsource-variable/fredoka'
import './fonts/kana.css'
import './index.css'

// The kanji of the Japanese font: a list of many small files, fetched beside the app and not before it
import('./fonts/kanji.css').catch(() => {})

tidy()

// An old copy of the app asking for files a new deploy removed is not a bug (opening the
// screen reloads the app, see update.js): don't report it. Never reload in the middle of a screen.
window.addEventListener('error', e => {
  if (!isStaleChunk(e.message)) reportError(e.message, e.filename ? `${e.filename}:${e.lineno}` : outside())
})
// "Script error." without a file: the browser hides errors of code that isn't ours (Telegram's script, or what
// the Telegram app itself runs in the page). Say what is known about the phone instead.
function outside() {
  const tg = window.Telegram?.WebApp
  return `not our code; Telegram's script ${scriptMissing ? 'missing' : `${tg?.platform} ${tg?.version}`}`
}
window.addEventListener('unhandledrejection', e => {
  if (!isStaleChunk(e.reason)) reportError(e.reason?.message || e.reason, 'promise')
})

// Motion's features load after the first screen; animations follow the phone's "reduce motion" setting
const motionFeatures = () => import('./motion/features').then(m => m.default, () => ({}))

// A crash shows a short message with a reload button instead of a blank screen
class ErrorBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError(err) { return { failed: !(isStaleChunk(err) && reloadForUpdate()) } }
  componentDidCatch(err, info) {
    forget()                                       // in case a kept copy is what broke the screen
    reportError(err?.message || err, info?.componentStack?.split('\n')[1]?.trim())
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="loading">
        <p>{document.documentElement.lang === 'fa' ? 'مشکلی پیش آمد.' : 'Something went wrong.'}</p>
        <button className="btn" onClick={() => location.reload()}>{document.documentElement.lang === 'fa' ? 'بارگذاری دوباره' : 'Reload'}</button>
      </div>
    )
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <LazyMotion features={motionFeatures} strict>
        <MotionConfig reducedMotion="user"><App /></MotionConfig>
      </LazyMotion>
    </ErrorBoundary>
  </React.StrictMode>
)
