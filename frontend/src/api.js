import { changedSince, keep, studied } from './saved'

const SERVER = import.meta.env.VITE_API_URL || 'http://localhost:8000'
// Where questions go: the app's own address online (see vite.config.js), the server itself locally
export let BASE = __API__

// Telegram signs initData; the backend verifies it to know who you are.
export function authHeaders() {
  const initData = window.Telegram?.WebApp?.initData
  if (initData) return { 'X-Telegram-Init-Data': initData }
  const dev = import.meta.env.VITE_DEV_USER
  return dev ? { 'X-Dev-User': dev } : {}
}

// What a request fails with when the server can't be reached (i18n.jsx has its Persian)
const OFFLINE = 'No connection. Check your internet and try again.'
export const offline = e => e.message === OFFLINE

const wait = ms => new Promise(r => setTimeout(r, ms))

// Saves on their way to the server (answers, grades): a reload for a new version waits for them
let saving = 0
export async function savesDone(maxMs = 8000) {
  const end = Date.now() + maxMs
  while (saving > 0 && Date.now() < end) await wait(100)
}

// Two parts of a screen asking the same thing at the same moment share one answer
const asking = new Map()

// Answers asked for before their screen is opened (api.soon): used once, within a few minutes, and only if
// nothing was learned in between
const FRESH = 5 * 60 * 1000
const ahead = new Map()
const useful = x => x && Date.now() - x.at < FRESH && !changedSince(x.at)
function soon(path) {
  if (useful(ahead.get(path))) return ahead.get(path).answer
  const at = Date.now(), answer = req('GET', path)
  ahead.set(path, { at, answer })
  answer.catch(() => ahead.delete(path))
  return answer
}

async function req(method, path, body) {
  if (method === 'GET') {
    const x = ahead.get(path)
    ahead.delete(path)
    if (useful(x)) return x.answer
    if (!asking.has(path)) {
      const at = Date.now()
      const answer = send_(method, path).then(data => { keep(path, data, at); return data }).finally(() => { if (asking.get(path) === answer) asking.delete(path) })
      asking.set(path, answer)
    }
    return asking.get(path)
  }
  saving += 1
  asking.clear()                                  // what is asked from now on must see this change
  try { return await send_(method, path, body) } finally { saving -= 1; asking.clear(); studied(path) }
}

// The answer index.html already asked for, if it was for this login: used once
function early(path) {
  const e = path === '/me' && window.earlyMe
  if (!e) return null
  window.earlyMe = null
  return e.login === window.Telegram?.WebApp?.initData ? e.answer : null
}

async function send_(method, path, body) {
  const send = () => fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...authHeaders() },
    body: body ? JSON.stringify(body) : undefined,
  })
  let res
  try {
    res = await (early(path) || send())
    // Not our server's answer but an error page on the way to it: go straight to the server from now on
    if (method === 'GET' && !(res.headers.get('content-type') || '').includes('json') && BASE !== SERVER) {
      BASE = SERVER
      res = await send()
    }
  } catch {
    // The free server may be waking up: try a read once more before giving up
    if (method !== 'GET') throw new Error(OFFLINE)
    await wait(1500)
    try { res = await send() } catch { throw new Error(OFFLINE) }
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Network error' }))
    if (err.detail?.code === 'join') {                 // not in the channel yet: the app shows how to join
      window.dispatchEvent(new CustomEvent('join', { detail: err.detail }))
      throw new Error('join')
    }
    throw new Error(typeof err.detail === 'string' ? err.detail : 'Request failed')
  }
  const data = await res.json()
  // badges earned by this request: the app shows them (BadgePopup). After a
  // quiz's last answer, wait for the results reveal to play first.
  if (data && Array.isArray(data.new_badges) && data.new_badges.length) {
    window.dispatchEvent(new CustomEvent('badges', {
      detail: { items: data.new_badges, delay: path.startsWith('/quiz/answer') ? 3200 : 300 },
    }))
  }
  return data
}

const get  = (path)       => req('GET',    path)
const post = (path, body) => req('POST',   path, body)
const put  = (path, body) => req('PUT',    path, body)
const del  = (path)       => req('DELETE', path)

// "Asia/Tehran"; null on a very old phone
export function phoneZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null } catch { return null }
}

export const api = {
  soon,                                             // soon('/deck?limit=30'): ask now what a screen will ask later
  channelCheck: () => post('/channel/check'),
  channelPreview: () => get('/channel/preview'),
  // words
  words: ({ level, topic, search, mine = false, fix = false, limit = 50, offset = 0 } = {}) => {
    const p = new URLSearchParams()
    if (mine)           p.set('mine', '1')
    if (fix)            p.set('fix', '1')
    if (level)          p.set('level',  level)
    if (topic != null)  p.set('topic',  topic)
    if (search)         p.set('search', search)
    p.set('limit',  limit)
    p.set('offset', offset)
    return get(`/words?${p}`)
  },
  word:        (id)    => get(`/words/${encodeURIComponent(id)}`),
  // v= changes whenever the answer's shape changes: phones keep found answers for a day (Cache-Control)
  anime:       (id)    => get(`/anime/${encodeURIComponent(id)}?v=4`),
  animePeek:   (id)    => get(`/anime/${encodeURIComponent(id)}?peek=1&v=4`),   // cache only, no quota
  animePlain:  (id, scene, lang) => get(`/anime/${encodeURIComponent(id)}/plain/${encodeURIComponent(scene)}?lang=${lang}`),
  levels:      ()      => get('/levels'),
  topics:      (level) => get(`/topics?level=${level}`),

  // me
  me:          ()       => get('/me'),
  meQuiet:     ()       => get('/me?quiet=1'),      // in the middle of something: a newly opened level is told about later
  myZone:      (tz)     => post('/me/zone', { tz }),    // this phone's time zone, when the server has another
  saveSettings:(values) => put('/me/settings', values),
  onboard:     (answers) => post('/onboard', answers),
  shareProgress: () => post('/share/progress'),
  wordDone:    ()       => post('/home/word/done'),
  tutorStatus: ()       => get('/tutor/status'),
  tutorAsk:    (body)   => post('/tutor/ask', body),
  quizExplain: (body)   => post('/quiz/explain', body),

  // spaced repetition
  // the one deck: words, IT words, kanji, grammar (kinds: only these, e.g. 'kana'; more: past today's share)
  deck:        (limit = 30, kinds = null, more = false) => get(`/deck?limit=${limit}${kinds ? `&kinds=${kinds}` : ''}${more ? '&more=1' : ''}`),
  // grade 0-3 from the buttons, or a kanji's own checks as results
  grade:       (word_id, grade, results = null) => post('/review/grade', { word_id, grade, results }),
  addReview:   (word_id, tomorrow = false) => post('/review/add', { word_id, tomorrow }),

  // words and kanji missed again and again: how many, and the bot sends either as a PDF
  mistakes:    () => get('/mistakes'),
  mistakesPdf: (part) => post(`/mistakes/pdf?part=${part}`),   // 'words' or 'kanji'

  // personal words
  addMyWord:   (word, reading, meaning)  => post('/mywords', { word, reading, meaning }),
  delMyWord:   (id)                      => del(`/mywords/${encodeURIComponent(id)}`),

  // quiz
  quizStart:  ({ level, topic = null, total = 10, mode = 'meaning', missed_only = false, time_limit = 0, trial = false, rescue = false, test = null, today = false, around = null }) =>
                post('/quiz/start', { level, topic, total, mode, missed_only, time_limit, trial, rescue, test, today, around }),
  botInfo:    () => get('/bot/info'),
  quizAnswer: (answer, { timed_out = false, ms = null } = {}) => post('/quiz/answer', { answer, timed_out, ms }),
  quizStop:   ()       => post('/quiz/stop'),
  cats:       avoid    => get(`/cats?avoid=${encodeURIComponent(avoid.join(','))}`),
  quizProgress: ({ level, topic, mode }) => {
    const p = new URLSearchParams({ mode })
    if (level) p.set('level', level)
    if (topic != null) p.set('topic', topic)
    return get(`/quiz/progress?${p}`)
  },

  // badges and streak rescue
  badges:      () => get('/badges'),
  // small things only the app sees (cat taps, tracks, screens…); never blocks or throws
  event:       (name, value = '', tier = 0) => post('/events', { name, value: String(value), tier }).catch(() => {}),

  // IT Japanese
  adminStats:  ()               => get('/admin/stats'),
  it:          ()               => get('/it'),
  itUnit:      (id)             => get(`/it/units/${encodeURIComponent(id)}`),
  itFinish:    (id, answers)    => post(`/it/finish/${encodeURIComponent(id)}`, { answers }),
  itAddWord:   (id)             => post('/it/words', { id }),
  itAnime:     (id, peek = false) => get(`/it/anime/${encodeURIComponent(id)}?v=4${peek ? '&peek=1' : ''}`),
  itAnimePlain: (id, scene, lang) => get(`/it/anime/${encodeURIComponent(id)}/plain/${encodeURIComponent(scene)}?lang=${lang}`),

  // the alphabet course (hiragana and katakana)
  kana:        ()                        => get('/kana'),
  kanaChoice:  (choice)                  => post('/kana/choice', { choice }),
  kanaFinish:  (lesson, correct, total, missed = [], right = []) => post('/kana/finish', { lesson, correct, total, missed, right }),

  // Kanji
  kanji:          ()                 => get('/kanji'),
  kanjiPlan:      (plan)             => put('/kanji/plan', { plan }),
  kanjiDetail:    (ch)               => get(`/kanji/k/${encodeURIComponent(ch)}`),
  kanjiLesson:    ()                 => get('/kanji/lesson'),
  kanjiLessonDone:(kanji)            => post('/kanji/lesson/done', { kanji }),
  kanjiQuiz:      (section, scope, count = 10) => post('/kanji/quiz', { section, scope, count }),
  kanjiCards:     (scope, count = 20) => get(`/kanji/cards?scope=${encodeURIComponent(scope)}&count=${count}`),
  kanjiAnswer:    (correct, kanji)   => post('/kanji/quiz/answer', { correct, kanji }),
  kanjiFinish:    (section, scope, correct, total, answered) => post('/kanji/quiz/finish', { section, scope, correct, total, answered }),

  // grammar (its reviews are in the one deck)
  grammar:       ()                   => get('/grammar'),
  grammarLesson: (id)                 => get(`/grammar/lessons/${encodeURIComponent(id)}`),
  grammarFinish: (id, right, missed)  => post(`/grammar/lessons/${encodeURIComponent(id)}/finish`, { right, missed }),
  grammarPoint:  (id)                 => get(`/grammar/points/${encodeURIComponent(id)}`),

  // stats
  learn:       () => get('/learn'),
  stats:       () => get('/stats'),
  leaderboard: () => get('/leaderboard'),
  reset:       () => post('/reset'),
}

// Crashes on the phone are sent to the server, which alerts the admin (at most 3 per visit, the same one once)
const reported = new Set()
// Only the screen name (#review), never Telegram's sign-in data that can sit in the address
function screenName() {
  const h = location.hash.slice(1).split(/[?&]/)[0]
  return /^[a-z]+$/.test(h) ? `#${h}` : ''
}

export function reportError(message, where = '') {
  if (reported.size >= 3 || reported.has(String(message))) return
  reported.add(String(message))
  fetch(`${BASE}/client-error`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: String(message).slice(0, 500), where: `${where} ${screenName()}`.slice(0, 300) }),
  }).catch(() => {})
}
