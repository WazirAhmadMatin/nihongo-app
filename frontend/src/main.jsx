import React from 'react'
import ReactDOM from 'react-dom/client'
import { LazyMotion, MotionConfig } from 'motion/react'
import App from './App.jsx'
import { BASE, reportError } from './api'
import '@fontsource-variable/vazirmatn'
import '@fontsource-variable/fredoka'
import './index.css'

// Wake the server while the app is still starting (free hosting sleeps when idle)
fetch(`${BASE}/health`).catch(() => {})

window.addEventListener('error', e => reportError(e.message, `${e.filename}:${e.lineno}`))
window.addEventListener('unhandledrejection', e => reportError(e.reason?.message || e.reason, 'promise'))

// Motion's features load after the first screen; animations follow the phone's "reduce motion" setting
const motionFeatures = () => import('./motion/features').then(m => m.default, () => ({}))

// A crash shows a short message with a reload button instead of a blank screen
class ErrorBoundary extends React.Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err, info) { reportError(err?.message || err, info?.componentStack?.split('\n')[1]?.trim()) }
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
