import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import { m } from 'motion/react'
import { useTelegram, confirmLeave, goBack, useBackDepth, hasLeaveGuard } from './hooks/useTelegram'
import { resetVisit, visit } from './visit'
import './home/onboard.css'          // JoinGate's: styles stay in the first file so their order never changes
import { api, phoneZone } from './api'
import { saved } from './saved'
import { fontsFor } from './fonts/ahead'
import { LangContext, useDocumentLang, useT, LANGS } from './i18n'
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
import { inkDrop, warmInk } from './fx/spark'
import LookUp, { preloadPages } from './LookUp'
import { lookUp } from './lookup'

startTracking()

// Only the home screen is in the first download; each section loads when opened.
// A section that fails to load after a new deploy reloads the app once (see update.js).
const page = load => lazy(() => load().catch(reloadOnce))

const QuizTab     = page(() => import('./tabs/QuizTab'))
const ReviewTab   = page(() => import('./tabs/ReviewTab'))
const LearnTab    = page(() => import('./tabs/LearnTab'))
const WordsTab    = page(() => import('./tabs/WordsTab'))
const MeTab       = page(() => import('./tabs/MeTab'))
const SettingsTab = page(() => import('./tabs/SettingsTab'))
const ITTab       = page(() => import('./tabs/ITTab'))
const AdminTab    = page(() => import('./tabs/AdminTab'))
const KanjiTab    = page(() => import('./tabs/KanjiTab'))
const KanaTab     = page(() => import('./tabs/KanaTab'))
const GrammarTab  = page(() => import('./tabs/GrammarTab'))
const JoinGate    = page(() => import('./JoinGate'))
const Onboard     = page(() => import('./home/Onboard'))

const PATHS = ['learn', 'quiz', 'words', 'me', 'review', 'settings', 'it', 'kanji', 'kana', 'grammar', 'admin']
const OLD_PATHS = { stats: 'me' }              // buttons in bot messages sent before the five tabs
// While a new learner does the alphabet first, these wait behind a gentle gate
const AFTER_KANA = ['review', 'quiz', 'kanji', 'grammar']
// Bottom tab bar: Today, Learn, Quiz, Words, Me
const TABS = [[null, 'home'], ['learn', 'book'], ['quiz', 'quiz'], ['words', 'search'], ['me', 'me']]
const isTab = p => TABS.some(([x]) => x === p)
// The tab each other screen belongs to: lit in the bar while that screen is open
const TAB_OF = { grammar: 'learn', kanji: 'learn', kana: 'learn', it: 'learn', review: 'words', settings: 'me', admin: 'me' }
// Screens slide in from the side of the tab they come from (a tab's inner screens come in from the end)
const ORDER = { home: 0, learn: 1, quiz: 2, words: 3, me: 4, grammar: 5, kanji: 5, kana: 5, it: 5, review: 5, settings: 5, admin: 5 }
const SLIDE = { type: 'spring', stiffness: 380, damping: 34, mass: 0.8 }
const PILL = { type: 'spring', stiffness: 500, damping: 38 }
const TAB_LABELS = {
  en: { home: 'Today', learn: 'Learn', quiz: 'Quiz', words: 'Words', me: 'Me' },
  fa: { home: 'امروز', learn: 'یادگیری', quiz: 'آزمونک', words: 'واژه‌ها', me: 'من' },
}
const TITLES = {
  en: { review: 'Review', quiz: 'Quiz', learn: 'Learn', words: 'Words', me: 'Me', settings: 'Settings', it: 'IT Japanese', kanji: 'Kanji', kana: 'Alphabet', grammar: 'Grammar', admin: 'Dashboard' },
  fa: { review: 'مرور', quiz: 'آزمونک', learn: 'یادگیری', words: 'واژه‌ها', me: 'من', settings: 'تنظیمات', it: 'ژاپنی IT', kanji: 'کانجی', kana: 'الفبا', grammar: 'دستور زبان', admin: 'Dashboard' },
}

// A section this learner doesn't have (the owner's pages)
function NotFound() { return <div className="empty">{useT().t('notFound')}</div> }

// Language before the server answers: last choice on this device, else Telegram's language
function initialLang() {
  try { const l = localStorage.getItem('lang'); if (LANGS[l]) return l } catch { /* storage off */ }
  return window.Telegram?.WebApp?.initDataUnsafe?.user?.language_code === 'fa' ? 'fa' : 'en'
}

// Bot buttons open the app at #review / #me; Telegram can also pass start_param
const toPath = p => (PATHS.includes(p) ? p : OLD_PATHS[p] || null)
const startParam = () => window.Telegram?.WebApp?.initDataUnsafe?.start_param || ''
// Telegram adds its own data behind the name: #review?tgWebAppData=…
const hashName = () => window.location.hash.slice(1).split(/[?&]/)[0]
const initialPath = () => toPath(hashName()) || toPath(startParam())

// A channel post's "Open in the app": the page of its word (w_N5-0001) or kanji (k_65e5) opens over Today
// (as the start parameter, or behind # when it came through the bot's chat)
function startItem() {
  const [, kind, id] = /^([wk])_([\w-]{1,40})$/.exec(startParam()) || /^([wk])_([\w-]{1,40})$/.exec(hashName()) || []
  if (kind === 'w') return { kind: 'word', id }
  const ch = kind === 'k' && /^[0-9a-f]{4,5}$/.test(id) ? String.fromCodePoint(parseInt(id, 16)) : ''
  return /^\p{Script=Han}$/u.test(ch) ? { kind: 'kanji', ch } : null
}

// "Quiz me on these" (Words): straight into a quiz of the words missed most, any level
const MISSED_QUIZ = { mode: 'meaning', level: null, topic: null, missed: true, count: 10, retry: false, timeLimit: 0 }

export default function App() {
  const { tg, ready } = useTelegram()
  const inTelegram = !!tg?.initData
  const [path,   setPath]   = useState(initialPath)
  // today's copy from the last visit shows at once; the server's answer replaces it
  const [me,     setMe]     = useState(() => { const m = saved('/me', true); return m && !m.home?.onboard ? { ...m, kept: true } : null })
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

  const zoneAsked = useRef(false)
  const loadMe = useCallback(() => {
    api.me().then(d => {
      setMe(d); setError(null)
      if (LANGS[d.user?.lang]) remember(d.user.lang)
      if (d.rewards?.nap_used) showBadges([{ id: 'nap_used', level: 1 }], 600)
      if (d.levels?.just_unlocked) showBadges([{ id: 'levels_open', level: 1, lv: d.levels.just_unlocked }], 900)
      // Their day and reminders follow this phone's time zone (asked once per visit: the server may wait for a safe moment)
      const tz = phoneZone()
      if (tz && d.user && tz !== d.user.tz && !d.home?.onboard && !zoneAsked.current) {
        zoneAsked.current = true
        api.myZone(tz).then(r => { if (r.moved) loadMe() }).catch(() => {})
      }
    }).catch(e => setError(e.message))
  }, [])
  useEffect(() => { loadMe() }, [loadMe])

  // Once Home is up, fetch the other screens quietly so switching tabs never waits: their code, then what
  // the tabs show if this phone has no copy yet, one after another. (Not /badges: asking for the medals
  // can earn one, and its card belongs to the Me tab)
  const up = !!me && !me.kept
  useEffect(() => {
    if (!up) return
    const later = window.requestIdleCallback || (f => setTimeout(f, 1200))
    // A failure here only means a newer version is out: opening the tab reloads then
    const quiet = () => {}
    const id = later(async () => {
      warmInk()
      for (const load of [() => import('./tabs/LearnTab'), () => import('./tabs/ReviewTab'), () => import('./tabs/QuizTab'), () => import('./tabs/WordsTab'), () => import('./tabs/MeTab'), () => import('./tabs/GrammarTab'), () => import('./tabs/KanjiTab'), preloadPages]) load().catch(quiet)
      // Today's reviews, the likely next tap, with the font of the first cards
      if (me.today?.due + me.today?.new > 0 && !me.kana?.first) api.soon('/deck?limit=30').then(({ items: [a, b] }) => { fontsFor([a?.word?.kanji, b?.word?.kanji], 600); fontsFor(a?.word?.example_jp, 400) }).catch(quiet)
      for (const [path, ask] of [['/learn', api.learn], ['/stats', api.stats], ['/words?mine=1&limit=30&offset=0', () => api.words({ mine: true, limit: 30 })],
        ['/leaderboard', api.leaderboard]]) if (!saved(path)) await ask().catch(quiet)
      // The grammar lesson of today's path
      if (!me.grammar?.today && !me.home?.onboard) import('./grammar/ahead').then(m => m.lessonAhead(me.grammar?.next?.id)).catch(quiet)
    })
    return () => (window.cancelIdleCallback || clearTimeout)(id)
  }, [up])

  // Explorer and Night Mode: which screens were opened today, and dark mode (once a day each, server-side)
  const signedIn = !!me && !me.kept          // the server has answered
  useEffect(() => {
    if (!signedIn) return
    api.event('screen', path || 'home')
  }, [path, signedIn])
  useEffect(() => {
    if (signedIn && document.documentElement.getAttribute('data-theme') === 'dark') api.event('dark')
  }, [signedIn])

  // Someone who came straight from a channel link never pressed Start in the bot, so it can't remind
  // them: ask once whether it may write (after the first run, when they know what the app is)
  const settled = signedIn && !join && (!me.home?.onboard || onboarded)
  const linkDone = useRef(false)
  useEffect(() => {
    if (!settled || linkDone.current) return
    linkDone.current = true
    const item = startItem()
    if (item) lookUp(item)
    const w = window.Telegram?.WebApp
    if (!w?.initData || !startParam() || w.initDataUnsafe?.user?.allows_write_to_pm) return
    try {
      if (localStorage.getItem('askedWrite')) return
      localStorage.setItem('askedWrite', '1')
      w.requestWriteAccess?.(ok => { if (ok) api.event('can_write') })
    } catch { /* older Telegram, or storage off */ }
  }, [settled])

  // The tab an inner screen was opened from: back returns there (null = Today)
  const root = useRef(null)
  const goHome = useCallback(() => confirmLeave(() => {
    root.current = null
    resetVisit()
    setPath(null); setMissed(false); setPreset(null)
    loadMe()
    if (window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search)
    window.scrollTo(0, 0)
  }), [loadMe])

  // intent: what the new screen should show first, e.g. { meView: 'medals' }
  const open = (p, quizPreset = null, intent = null) => {
    if (p === null) return goHome()
    if (p === path && !quizPreset && !intent) { goBack(); return }       // its own tab again: back to the section's front page
    confirmLeave(() => {
      if (path === 'review') loadMe()                         // the counts on the next screen's buttons
      if (isTab(p)) root.current = null
      else if (isTab(path)) root.current = path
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
    const onHash = () => openRef.current(toPath(hashName()))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // Telegram's own back button: one step back inside the screen first (a lesson back to its
  // section, a sheet closed, the step before in onboarding), then the tab it was opened from.
  const { all: depth, page: inner } = useBackDepth()
  const back = useCallback(() => { if (!goBack()) root.current ? openRef.current(root.current) : goHome() }, [goHome])
  useEffect(() => {
    const bb = tg?.BackButton
    if (!bb) return
    if (path || depth) { bb.show(); bb.onClick(back) } else bb.hide()
    return () => bb.offClick?.(back)
  }, [path, depth, tg, back])

  // still on the alphabet: the review tab opens for the letters learned so far, words wait
  const letters = !!me?.kana?.first && !gateOff && path === 'review' && me.kana.cards > 0 && !visit.reviewKinds
  const gated = !!me?.kana?.first && !gateOff && !letters

  if (!ready) return <Loading className="loading jp" text="読み込み中…" />
  // (the tab bar hides itself while a quiz or review is in progress: see useFocus)

  return (
    <LangContext.Provider value={{ lang, setLang }}>
    <MeContext.Provider value={{ me, reload: loadMe }}>
    {join ? <Suspense fallback={<Loading className="loading jp" text="読み込み中…" />}><JoinGate info={join} /></Suspense> : me?.home?.onboard && !onboarded ? (
      <Suspense fallback={<Loading className="loading jp" text="読み込み中…" />}>
        <Onboard onDone={goal => { setOnboarded(true); loadMe(); if (goal === 'kana') open('kana') }} />
      </Suspense>
    ) : (
    <div className="app">
      {path && (
        <header className={`topbar ${isTab(path) && !inner ? 'is-tab' : ''}`}>   {/* a tab has its own big title; this bar shows inside a quiz */}
          {/* Inside Telegram, its native back button is used instead */}
          {inTelegram || (isTab(path) && !inner) ? <span />
            : <button className="back" onClick={back}>{/* ‹ mirrors itself in Persian */}‹ {depth ? (lang === 'fa' ? 'بازگشت' : 'Back') : TAB_LABELS[lang][root.current || 'home']}</button>}
          <div className="topbar-title">{TITLES[lang][path]}</div>
          <div className="topbar-end"><SoundToggle className="icon-btn small" /></div>
        </header>
      )}

      <m.main key={`${path || 'home'}-${visitNo}`} initial={{ opacity: 0, x: slide }} animate={{ opacity: 1, x: 0 }} transition={SLIDE}>
        {gated && AFTER_KANA.includes(path) ? (
          <AlphabetGate status={me.kana} onGo={() => open('kana')} onLater={() => setGateOff(true)} />
        ) : <Suspense fallback={<Loading className="loading jp" text="読み込み中…" />}>
        {path === null       && <HomeScreen me={me} error={error} onOpen={open} onReload={loadMe}
                                  onRescue={(p, where) => where ? open(where) : open('quiz', { ...p, n: Date.now() })} />}
        {path === 'review'   && <ReviewTab onDone={goHome} onQuiz={letters ? null : () => open('quiz')} kinds={letters ? 'kana' : visit.reviewKinds || null} />}
        {path === 'quiz'     && <QuizTab key={missed ? 'missed' : preset ? `rescue-${preset.n}` : 'all'} defaultLevel={me?.user?.level || 'N5'}
                                  presetMissed={missed} preset={preset} onHome={goHome} />}
        {path === 'learn'    && <LearnTab onOpen={open} />}
        {path === 'words'    && <WordsTab onOpen={open} gated={gated} onQuizMissed={() => open('quiz', { ...MISSED_QUIZ, n: Date.now() })} />}
        {path === 'me'       && <MeTab onOpen={open} onStartQuiz={p => open('quiz', { ...p, n: Date.now() })} />}
        {path === 'settings' && <SettingsTab onSaved={loadMe} />}
        {path === 'kanji'    && <KanjiTab />}
        {path === 'kana'     && <KanaTab onFinished={goHome} />}
        {path === 'grammar'  && <GrammarTab onHome={goHome} />}
        {path === 'it'       && (me?.features?.it ? <ITTab /> : me && <NotFound />)}
        {path === 'admin'    && (me?.features?.admin ? <AdminTab /> : me && <NotFound />)}
        </Suspense>}
      </m.main>

      <nav className="tabbar" aria-label={lang === 'fa' ? 'بخش‌ها' : 'Sections'}>
        {TABS.map(([p, icon]) => {
          const here = path === p || (!!path && TAB_OF[path] === p)
          return (
          <button key={icon} className="tab" aria-current={here ? 'page' : undefined}
            onClick={e => { window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.(); if (p !== path) inkDrop(e.currentTarget); open(p) }}>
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
