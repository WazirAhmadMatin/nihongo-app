import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { m } from 'motion/react'
import { useTelegram, confirmLeave, goBack, useBackDepth, hasLeaveGuard } from './hooks/useTelegram'
import { resetVisit } from './visit'
import JoinGate from './JoinGate'
import { api } from './api'
import { LangContext, useDocumentLang, LANGS } from './i18n'
import { MeContext } from './levels'
import HomeScreen  from './tabs/HomeScreen'
import Icon from './Icon'
import SoundToggle from './SoundToggle'
import { music } from './music'
import BadgePopup, { showBadges } from './badges/BadgePopup'
import { startTracking, trackScreen } from './track'
import { AlphabetGate } from './kana/Ask'
import { reloadOnce } from './update'
import { stopAllSounds } from './sounds'
import Loading from './Loading'
import LookUp from './LookUp'

startTracking()

// Only the home screen is in the first download; each section loads when opened.
// A section that fails to load after a new deploy reloads the app once (see update.js).
const page = load => lazy(() => load().catch(reloadOnce))

const QuizTab     = page(() => import('./tabs/QuizTab'))
const ReviewTab   = page(() => import('./tabs/ReviewTab'))
const StatsTab    = page(() => import('./tabs/StatsTab'))
const SettingsTab = page(() => import('./tabs/SettingsTab'))
const ITTab       = page(() => import('./tabs/ITTab'))
const AdminTab    = page(() => import('./tabs/AdminTab'))
const KanjiTab    = page(() => import('./tabs/KanjiTab'))
const KanaTab     = page(() => import('./tabs/KanaTab'))
const GrammarTab  = page(() => import('./tabs/GrammarTab'))
const ExpressionsTab = page(() => import('./tabs/ExpressionsTab'))
const Onboard     = page(() => import('./home/Onboard'))

const PATHS = ['review', 'quiz', 'stats', 'settings', 'it', 'kanji', 'kana', 'grammar', 'expressions', 'admin']
// While a new learner does the alphabet first, these wait behind a gentle gate
const AFTER_KANA = ['review', 'quiz', 'kanji', 'grammar', 'expressions']
// Bottom tab bar (settings opens from the gear on Home)
const TABS = [[null, 'home'], ['review', 'cards'], ['kanji', 'kanji'], ['quiz', 'quiz'], ['stats', 'chart']]
// Screens slide in from the side of the tab they come from (the rest come in from the end)
const ORDER = { home: 0, review: 1, kanji: 2, quiz: 3, stats: 4, settings: 5, kana: 5, grammar: 5, expressions: 5, it: 5, admin: 5 }
const SLIDE = { type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }
const PILL = { type: 'spring', stiffness: 500, damping: 38 }
const TAB_LABELS = {
  en: { home: 'Home', review: 'Review', kanji: 'Kanji', quiz: 'Quiz', words: 'Words', stats: 'Progress' },
  fa: { home: 'خانه', review: 'مرور', kanji: 'کانجی', quiz: 'آزمونک', words: 'واژه‌ها', stats: 'پیشرفت' },
}
const TITLES = {
  en: { review: 'Review', quiz: 'Quiz', words: 'Word list', stats: 'Progress', settings: 'Settings', it: 'IT Japanese', kanji: 'Kanji', kana: 'Alphabet', grammar: 'Grammar', expressions: 'Expressions', admin: 'Dashboard' },
  fa: { review: 'مرور', quiz: 'آزمونک', words: 'فهرست واژه‌ها', stats: 'پیشرفت', settings: 'تنظیمات', it: 'ژاپنی IT', kanji: 'کانجی', kana: 'الفبا', grammar: 'دستور زبان', expressions: 'اصطلاح‌ها', admin: 'Dashboard' },
}

// Language before the server answers: last choice on this device, else Telegram's language
function initialLang() {
  try { const l = localStorage.getItem('lang'); if (LANGS[l]) return l } catch { /* storage off */ }
  return window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code === 'fa' ? 'fa' : 'en'
}

// Bot buttons open the app at #review / #stats; Telegram can also pass start_param
function initialPath() {
  const p = (window.location.hash || '').slice(1) || window.Telegram?.WebApp?.initDataUnsafe?.start_param || ''
  return PATHS.includes(p) ? p : null
}

// "Quiz me on these" (Progress): straight into a quiz of the words missed most, any level
const MISSED_QUIZ = { mode: 'meaning', level: null, topic: null, missed: true, count: 10, retry: false, timeLimit: 0 }

export default function App() {
  const { tg, ready } = useTelegram()
  const inTelegram = !!tg?.initData
  const [path,   setPath]   = useState(initialPath)
  const [me,     setMe]     = useState(null)
  const [missed, setMissed] = useState(false)
  const [preset, setPreset] = useState(null)        // quiz settings from the streak rescue card
  const [error,  setError]  = useState(null)
  const [join,   setJoin]   = useState(null)        // not in the channel yet: { channel, url }
  const [lang,   setLangState] = useState(initialLang)
  const [gateOff, setGateOff] = useState(false)     // "open it anyway": the alphabet gate stays away this session
  const [onboarded, setOnboarded] = useState(false) // finished the first run just now
  const [visitNo, setVisitNo] = useState(0)          // goes up each time someone comes back: Home starts fresh
  useDocumentLang(lang)

  // which way the new screen slides in: forward along the tab bar, or back
  const prev = useRef(path)
  const from = ORDER[prev.current || 'home'], to = ORDER[path || 'home']
  const dir = useRef(1)
  if (prev.current !== path) { dir.current = to >= from ? 1 : -1; prev.current = path }
  const slide = dir.current * (lang === 'fa' ? -1 : 1) * 28

  const remember = l => { setLangState(l); try { localStorage.setItem('lang', l) } catch { /* storage off */ } }
  // Pick a language: applies at once, then saved for the app and the bot
  const setLang = useCallback(l => {
    remember(l)
    api.saveSettings({ lang: l }).then(() => setMe(d => d && { ...d, user: { ...d.user, lang: l } })).catch(() => {})
  }, [])

  useEffect(() => {
    const on = e => setJoin(e.detail)
    window.addEventListener('join', on)
    return () => window.removeEventListener('join', on)
  }, [])

  // calm music everywhere; the quiz switches to its own track while questions are on screen
  useEffect(() => { music.setScene('calm') }, [])
  useEffect(() => { trackScreen(path || 'home') }, [path])
  // Leaving a screen stops its sounds, including a clip still loading on a slow connection,
  // so it never starts playing on the next screen. Hiding the app stops them too.
  useEffect(() => stopAllSounds, [path])
  // Coming back to the app (after switching away or minimizing it) starts fresh on Home with every
  // sheet, chat and option closed. An unfinished lesson or quiz stays where it was, because
  // dropping it would throw the work away.
  const away = useRef(false)
  const freshRef = useRef(null)
  freshRef.current = () => {
    resetVisit()
    setPath(null); setMissed(false); setPreset(null); setGateOff(false)
    setVisitNo(n => n + 1)
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
    window.scrollTo(0, 0)
    loadMe()
  }
  useEffect(() => {
    const leave = () => { stopAllSounds(); away.current = true }
    const back = () => {
      if (away.current && !hasLeaveGuard()) freshRef.current()
      away.current = false
    }
    const onVis = () => (document.visibilityState === 'hidden' ? leave() : back())
    document.addEventListener('visibilitychange', onVis)
    // Telegram's own minimize/restore (newer apps), which doesn't always hide the page
    const tgApp = window.Telegram?.WebApp
    try { tgApp?.onEvent?.('deactivated', leave); tgApp?.onEvent?.('activated', back) } catch { /* older Telegram */ }
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      try { tgApp?.offEvent?.('deactivated', leave); tgApp?.offEvent?.('activated', back) } catch { /* older Telegram */ }
    }
  }, [])

  const loadMe = useCallback(() => {
    api.me().then(d => {
      setMe(d); setError(null)
      if (LANGS[d.user?.lang]) remember(d.user.lang)
      if (d.rewards?.nap_used) showBadges([{ id: 'nap_used', level: 1 }], 600)
      if (d.levels?.just_unlocked) showBadges([{ id: 'levels_open', level: 1, lv: d.levels.just_unlocked }], 900)
    }).catch(e => setError(e.message))
  }, [])
  useEffect(() => { loadMe() }, [loadMe])

  // Once Home is up, fetch the other screens quietly so switching tabs never waits
  useEffect(() => {
    const later = window.requestIdleCallback || (f => setTimeout(f, 1200))
    // A failure here only means a newer version is out: opening the tab reloads then
    const quiet = () => {}
    const id = later(() => { import('./tabs/ReviewTab').catch(quiet); import('./tabs/QuizTab').catch(quiet); import('./tabs/StatsTab').catch(quiet) })
    return () => (window.cancelIdleCallback || clearTimeout)(id)
  }, [])

  // Explorer and Night Mode: which screens were opened today, and dark mode (once a day each, server-side)
  const signedIn = !!me
  useEffect(() => {
    if (!signedIn) return
    api.event('screen', path || 'home')
  }, [path, signedIn])
  useEffect(() => {
    if (signedIn && document.documentElement.getAttribute('data-theme') === 'dark') api.event('dark')
  }, [signedIn])

  const goHome = useCallback(() => confirmLeave(() => {
    resetVisit()
    setPath(null); setMissed(false); setPreset(null)
    loadMe()
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
    window.scrollTo(0, 0)
  }), [loadMe])

  // intent: what the new screen should show first, e.g. { statsView: 'badges' }
  const open = (p, quizPreset = null, intent = null) => {
    if (p === null) return goHome()
    if (p === path && !quizPreset && !intent) { goBack(); return }       // its own tab again: back to the section's front page
    confirmLeave(() => {
      resetVisit(intent)                                      // a new screen starts on its front page, options folded
      if (p === path) setVisitNo(n => n + 1)                  // same screen with a new intent: start it again
      setPreset(quizPreset)
      setPath(p); window.scrollTo(0, 0)
      history.replaceState(null, '', `#${p}`)
    })
  }
  const openRef = useRef(open)
  openRef.current = open

  // navigate('review') from inside a screen (e.g. "Review cards to earn hearts")
  useEffect(() => {
    const on = e => openRef.current(e.detail.path, e.detail.preset ? { ...e.detail.preset, n: Date.now() } : null, e.detail.intent)
    window.addEventListener('nav', on)
    return () => window.removeEventListener('nav', on)
  }, [])

  // #review, #quiz … in the address also switch screens after start (links, the browser's back)
  useEffect(() => {
    const onHash = () => { const p = window.location.hash.slice(1); openRef.current(PATHS.includes(p) ? p : null) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Telegram's own back button: one step back inside the screen first (a lesson back to its
  // section, a sheet closed, the step before in onboarding), Home from a section's front page.
  const depth = useBackDepth()
  const back = useCallback(() => { if (!goBack()) goHome() }, [goHome])
  useEffect(() => {
    const bb = tg?.BackButton
    if (!bb) return
    if (path || depth) { bb.show(); bb.onClick(back) } else bb.hide()
    return () => bb.offClick?.(back)
  }, [path, depth, tg, back])

  // still on the alphabet: the review tab opens for the letters learned so far, words wait
  const letters = !!me?.kana?.first && !gateOff && path === 'review' && me.kana.cards > 0

  if (!ready) return <Loading className="loading jp" text="読み込み中…" />
  // (the tab bar hides itself while a quiz or review is in progress: see useFocus)

  return (
    <LangContext.Provider value={{ lang, setLang }}>
    <MeContext.Provider value={{ me, reload: loadMe }}>
    {join ? <JoinGate info={join} /> : me?.home?.onboard && !onboarded ? (
      <Suspense fallback={<Loading className="loading jp" text="読み込み中…" />}>
        <Onboard onDone={goal => { setOnboarded(true); loadMe(); if (goal === 'kana') open('kana') }} />
      </Suspense>
    ) : (
    <div className="app">
      {path && (
        <header className="topbar">
          {/* Inside Telegram, its native back button is used instead */}
          {inTelegram || (path !== 'settings' && !depth) ? <span />
            : <button className="back" onClick={back}>{/* ‹ mirrors itself in Persian */}‹ {depth ? (lang === 'fa' ? 'بازگشت' : 'Back') : TAB_LABELS[lang].home}</button>}
          <div className="topbar-title">{TITLES[lang][path]}</div>
          <div className="topbar-end"><SoundToggle className="icon-btn small" /></div>
        </header>
      )}

      <m.main key={`${path || 'home'}-${visitNo}`} initial={{ opacity: 0, x: slide }} animate={{ opacity: 1, x: 0 }} transition={SLIDE}>
        {me?.kana?.first && !gateOff && !letters && AFTER_KANA.includes(path) ? (
          <AlphabetGate status={me.kana} onGo={() => open('kana')} onLater={() => setGateOff(true)} />
        ) : <Suspense fallback={<Loading className="loading jp" text="読み込み中…" />}>
        {path === null       && <HomeScreen me={me} error={error} onOpen={open} onReload={loadMe}
                                  onRescue={(p, where) => where ? open(where) : open('quiz', { ...p, n: Date.now() })} />}
        {path === 'review'   && <ReviewTab onDone={goHome} onQuiz={letters ? null : () => open('quiz')} kinds={letters ? 'kana' : null} />}
        {path === 'quiz'     && <QuizTab key={missed ? 'missed' : preset ? `rescue-${preset.n}` : 'all'} defaultLevel={me?.user?.level || 'N4'}
                                  presetMissed={missed} preset={preset} onHome={goHome} />}
        {path === 'stats'    && <StatsTab onQuizMissed={() => open('quiz', { ...MISSED_QUIZ, n: Date.now() })}
                                  onStartQuiz={p => open('quiz', { ...p, n: Date.now() })} />}
        {path === 'settings' && <SettingsTab onSaved={loadMe} />}
        {path === 'kanji'    && <KanjiTab />}
        {path === 'kana'     && <KanaTab onFinished={goHome} />}
        {path === 'expressions' && <ExpressionsTab />}
        {path === 'grammar'  && <GrammarTab onHome={goHome} />}
        {path === 'it'       && (me?.features?.it ? <ITTab /> : me && <div className="empty">Not found.</div>)}
        {path === 'admin'    && (me?.features?.admin ? <AdminTab /> : me && <div className="empty">Not found.</div>)}
        </Suspense>}
      </m.main>

      <nav className="tabbar" aria-label={lang === 'fa' ? 'بخش‌ها' : 'Sections'}>
        {TABS.map(([p, icon]) => {
          const here = path === p || (p === null && path === 'settings')
          return (
          <button key={icon} className="tab" aria-current={here ? 'page' : undefined}
            onClick={() => { window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.(); open(p) }}>
            {here && <m.span className="tab-pill" layoutId="tab-pill" transition={PILL} aria-hidden="true" />}
            <Icon name={icon} size={22} />
            <span>{TAB_LABELS[lang][p ?? 'home']}</span>
          </button>
          )
        })}
      </nav>
      <LookUp path={path} />
      <BadgePopup />
    </div>
    )}
    </MeContext.Provider>
    </LangContext.Provider>
  )
}
