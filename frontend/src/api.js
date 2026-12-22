export const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

// Telegram signs initData; the backend verifies it to know who you are.
export function authHeaders() {
  const initData = window.Telegram?.WebApp?.initData
  if (initData) return { 'X-Telegram-Init-Data': initData }
  const dev = import.meta.env.VITE_DEV_USER
  return dev ? { 'X-Dev-User': dev } : {}
}

const wait = ms => new Promise(r => setTimeout(r, ms))

// Saves on their way to the server (answers, grades): a reload for a new version waits for them
let saving = 0
export async function savesDone(maxMs = 8000) {
  const end = Date.now() + maxMs
  while (saving > 0 && Date.now() < end) await wait(100)
}

async function req(method, path, body) {
  if (method === 'GET') return send_(method, path, body)
  saving += 1
  try { return await send_(method, path, body) } finally { saving -= 1 }
}

async function send_(method, path, body) {
  const send = () => fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: body ? JSON.stringify(body) : undefined,
  })
  let res
  try {
    res = await send()
  } catch {
    // The free server may be waking up: try a read once more before giving up
    if (method !== 'GET') throw new Error('No connection. Check your internet and try again.')
    await wait(1500)
    try { res = await send() } catch { throw new Error('No connection. Check your internet and try again.') }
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

export const api = {
  channelCheck: () => post('/channel/check'),
  channelPreview: () => get('/channel/preview'),
  // words
  words: ({ level, topic, search, mine = false, limit = 50, offset = 0 } = {}) => {
    const p = new URLSearchParams()
    if (mine)           p.set('mine', '1')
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
  saveSettings:(values) => put('/me/settings', values),
  onboard:     (answers) => post('/onboard', answers),
  shareProgress: () => post('/share/progress'),
  wordDone:    ()       => post('/home/word/done'),
  tutorStatus: ()       => get('/tutor/status'),
  tutorAsk:    (body)   => post('/tutor/ask', body),
  quizExplain: (body)   => post('/quiz/explain', body),

  // spaced repetition
  // the one deck: words, IT words, kanji and kana (kinds: only these, e.g. 'kana')
  deck:        (limit = 30, kinds = null) => get(`/deck?limit=${limit}${kinds ? `&kinds=${kinds}` : ''}`),
  // grade 0-3 from the buttons, or a kanji's own checks as results
  grade:       (word_id, grade, results = null) => post('/review/grade', { word_id, grade, results }),
  addReview:   (word_id, tomorrow = false) => post('/review/add', { word_id, tomorrow }),

  // personal words
  myWords:     ()                        => get('/mywords'),
  addMyWord:   (word, reading, meaning)  => post('/mywords', { word, reading, meaning }),
  delMyWord:   (id)                      => del(`/mywords/${encodeURIComponent(id)}`),

  // quiz
  quizStart:  ({ level, topic = null, total = 10, mode = 'meaning', missed_only = false, time_limit = 0, trial = false, rescue = false, test = null, today = false, around = null }) =>
                post('/quiz/start', { level, topic, total, mode, missed_only, time_limit, trial, rescue, test, today, around }),
  refillHearts: () => post('/hearts/refill'),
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
  payRescue:   () => post('/rescue/pay'),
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

  // expressions: what people say, in short sets
  expressions:      ()           => get('/expressions'),
  expressionSet:    (id)         => get(`/expressions/${encodeURIComponent(id)}`),
  expressionsFinish:(id, missed) => post(`/expressions/${encodeURIComponent(id)}/finish`, { missed }),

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
  kanjiAnswer:    (correct)          => post('/kanji/quiz/answer', { correct }),
  kanjiFinish:    (section, scope, correct, total) => post('/kanji/quiz/finish', { section, scope, correct, total }),

  // grammar (its reviews are in the one deck)
  grammar:       ()                   => get('/grammar'),
  grammarLesson: (id)                 => get(`/grammar/lessons/${encodeURIComponent(id)}`),
  grammarFinish: (id, right, missed)  => post(`/grammar/lessons/${encodeURIComponent(id)}/finish`, { right, missed }),
  grammarPoint:  (id)                 => get(`/grammar/points/${encodeURIComponent(id)}`),

  // stats
  stats:       () => get('/stats'),
  leaderboard: () => get('/leaderboard'),
  reset:       () => post('/reset'),
}

// Crashes on the phone are sent to the server, which alerts the admin (at most 3 per visit)
let reported = 0
// Only the screen name (#review), never Telegram's sign-in data that can sit in the address
function screenName() {
  const h = location.hash.slice(1)
  return /^[a-z]+$/.test(h) ? `#${h}` : ''
}

export function reportError(message, where = '') {
  if (reported >= 3) return
  reported += 1
  fetch(`${BASE}/client-error`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: String(message).slice(0, 500), where: `${where} ${screenName()}`.slice(0, 300) }),
  }).catch(() => {})
}
