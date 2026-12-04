// Background music, composed in code with the Web Audio API (no files to download).
//   'calm'  home and the other screens: slow lo-fi chords, soft beat, pentatonic melody
//   'quiz'  while answering: fast, driving chiptune in A minor
// Plus two short jingles for the results: win() and lose().
//
// Browsers only allow sound after the user has tapped something, so the music starts
// on the first tap. It pauses when the app is hidden, and the on/off choice is saved.

const STORE = 'music'
let ctx = null, master = null, buses = {}, scene = null, timer = null
let enabled = (() => { try { return localStorage.getItem(STORE) !== 'off' } catch { return true } })()
const listeners = new Set()

const mtof = m => 440 * Math.pow(2, (m - 69) / 12)

// ── instruments ───────────────────────────────────────────────
function env(g, t, a, peak, d, sus, r, len) {
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + a)
  g.gain.exponentialRampToValueAtTime(Math.max(peak * sus, 0.0001), t + a + d)
  g.gain.setValueAtTime(Math.max(peak * sus, 0.0001), t + len)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len + r)
}

function tone(bus, t, midi, len, { type = 'sine', peak = .2, a = .01, d = .1, sus = .6, r = .2, cutoff = 4000, detune = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter()
  o.type = type; o.frequency.value = mtof(midi); o.detune.value = detune
  f.type = 'lowpass'; f.frequency.value = cutoff
  env(g, t, a, peak, d, sus, r, len)
  o.connect(f).connect(g).connect(bus)
  o.start(t); o.stop(t + len + r + .05)
}

let noiseBuf = null
function noise(bus, t, len, { peak = .2, hp = 6000, bp = 0 } = {}) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter()
  s.buffer = noiseBuf
  f.type = bp ? 'bandpass' : 'highpass'; f.frequency.value = bp || hp
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  s.connect(f).connect(g).connect(bus)
  s.start(t); s.stop(t + len + .02)
}

function kick(bus, t, peak = .5) {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + .14)
  g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .28)
  o.connect(g).connect(bus); o.start(t); o.stop(t + .3)
}

// ── the two songs: each step() plays one 16th-note step ───────
const CALM = {
  bpm: 76,
  // Fmaj7 → Em7 → Dm7 → Cmaj7 (+ a gentle G6 turnaround), two bars each
  chords: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59], [53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [55, 59, 62, 64]],
  // C D E G A: a soft pentatonic line, a note every few steps (null = rest)
  melody: [76, null, null, 74, null, 72, null, null, 69, null, null, null, 72, null, 74, null,
           76, null, 79, null, null, 76, null, 74, null, null, 72, null, null, null, null, null],
  step(bus, t, i, s) {
    const bar = Math.floor(i / 16) % 8, inBar = i % 16
    if (inBar === 0) CALM.chords[bar].forEach((m, k) =>
      tone(bus, t + k * .012, m, s * 15, { type: 'triangle', peak: .05, a: .04, d: .6, sus: .5, r: .8, cutoff: 1400, detune: k % 2 ? 4 : -4 }))
    if (inBar === 0) tone(bus, t, CALM.chords[bar][0] - 12, s * 7, { type: 'sine', peak: .14, a: .02, d: .3, sus: .6, r: .3 })
    if (inBar === 8) tone(bus, t, CALM.chords[bar][0] - 12 + (bar % 2 ? 7 : 0), s * 7, { type: 'sine', peak: .1, a: .02, d: .3, sus: .5, r: .3 })
    if (inBar === 0 || inBar === 10) kick(bus, t, .22)
    if (inBar === 4 || inBar === 12) noise(bus, t, .18, { peak: .05, bp: 1800 })        // brushed snare
    if (inBar % 2 === 0) noise(bus, t, .04, { peak: inBar % 4 ? .012 : .02 })          // soft hat
    const note = CALM.melody[i % 32]
    if (note && Math.floor(i / 32) % 2 === 0)                                            // melody every other phrase
      tone(bus, t, note, s * 2.5, { type: 'sine', peak: .06, a: .01, d: .25, sus: .3, r: .6, cutoff: 3000 })
  },
}

const QUIZ = {
  bpm: 142,
  // Am → F → G → E, one bar each
  roots: [45, 41, 43, 40],
  arps: [[69, 72, 76, 72], [65, 69, 72, 69], [67, 71, 74, 71], [64, 68, 71, 68]],
  lead: [81, null, 79, 81, null, 84, 83, null, 81, null, 79, null, 76, null, 79, 81,
         77, null, 76, 77, null, 81, 79, null, 77, null, 76, null, 72, null, 74, 76,
         79, null, 77, 79, null, 83, 81, null, 79, null, 77, null, 74, null, 76, 79,
         80, null, 80, 81, null, 83, 80, null, 76, null, null, null, 80, 83, 86, 88],
  step(bus, t, i, s) {
    const bar = Math.floor(i / 16) % 4, inBar = i % 16, phrase = Math.floor(i / 64) % 2
    const root = QUIZ.roots[bar]
    // driving octave bass on every 8th
    if (inBar % 2 === 0) tone(bus, t, root + (inBar % 4 ? 12 : 0), s * 1.6, { type: 'square', peak: .07, a: .005, d: .08, sus: .4, r: .05, cutoff: 900 })
    // fast arpeggio
    tone(bus, t, QUIZ.arps[bar][i % 4] + (inBar >= 8 ? 12 : 0), s * .8, { type: 'square', peak: .025, a: .003, d: .05, sus: .2, r: .04, cutoff: 3500 })
    // four-on-the-floor + snare on 2 and 4 + 16th hats
    if (inBar % 4 === 0) kick(bus, t, .45)
    if (inBar === 4 || inBar === 12) noise(bus, t, .14, { peak: .14, bp: 2200 })
    noise(bus, t, .03, { peak: inBar % 2 ? .012 : .025 })
    // lead melody on the second phrase, so it builds
    const note = QUIZ.lead[i % 64]
    if (phrase === 1 && note) tone(bus, t, note, s * 1.4, { type: 'sawtooth', peak: .03, a: .005, d: .1, sus: .5, r: .08, cutoff: 2600 })
    if (inBar === 0 && bar === 0) noise(bus, t, .6, { peak: .05, hp: 5000 })            // crash at the top
  },
}

const SONGS = { calm: CALM, quiz: QUIZ }
const VOLUME = { calm: .75, quiz: .7 }

// ── scheduler: plays a little ahead of time so it never stutters ─
const pos = { calm: { i: 0, t: 0 }, quiz: { i: 0, t: 0 } }
function tick() {
  const ahead = ctx.currentTime + .15
  for (const name of Object.keys(SONGS)) {
    if (buses[name].gain.value < .001 && name !== scene) continue   // silent and not wanted: skip
    const song = SONGS[name], s = 60 / song.bpm / 4, p = pos[name]
    if (p.t < ctx.currentTime) p.t = ctx.currentTime + .05
    while (p.t < ahead) { song.step(buses[name], p.t, p.i, s); p.i++; p.t += s }
  }
}

function boot() {
  if (ctx) return true
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return false
  ctx = new AC()
  master = ctx.createGain(); master.gain.value = .9
  const comp = ctx.createDynamicsCompressor()
  master.connect(comp).connect(ctx.destination)
  for (const name of Object.keys(SONGS)) {
    buses[name] = ctx.createGain(); buses[name].gain.value = 0; buses[name].connect(master)
  }
  timer = setInterval(tick, 40)
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    document.hidden ? ctx.suspend() : enabled && ctx.resume()
  })
  return true
}

function apply() {
  if (!ctx) return
  const now = ctx.currentTime
  for (const name of Object.keys(SONGS)) {
    const target = enabled && name === scene ? VOLUME[name] : 0
    const g = buses[name].gain
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(target, now + 1.2)   // crossfade
    if (target && name === 'quiz' && g.value < .01) pos.quiz.i = 0      // the quiz track starts from its top
  }
  if (enabled && !document.hidden) ctx.resume()
}

// Start on the first tap anywhere (browsers block sound before that)
function unlock() {
  window.removeEventListener('pointerdown', unlock, true)
  window.removeEventListener('keydown', unlock, true)
  if (enabled && boot()) apply()
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, true)
  window.addEventListener('keydown', unlock, true)
}

export const music = {
  setScene(name) { scene = name; apply() },
  isOn: () => enabled,
  toggle() {
    enabled = !enabled
    try { localStorage.setItem(STORE, enabled ? 'on' : 'off') } catch { /* storage off */ }
    if (enabled) boot()
    apply()
    listeners.forEach(f => f(enabled))
    return enabled
  },
  subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
  // Short jingles over the music for the results screen
  win() {
    if (!enabled || !ctx) return
    const t = ctx.currentTime + .05, s = .09
    ;[72, 76, 79, 84, 88].forEach((m, k) => tone(master, t + k * s, m, s * (k === 4 ? 5 : 1), { type: 'square', peak: .08, a: .005, d: .08, sus: .6, r: .2, cutoff: 4000 }))
    ;[60, 64, 67].forEach(m => tone(master, t + 4 * s, m, s * 5, { type: 'triangle', peak: .07, a: .01, d: .2, sus: .6, r: .4 }))
  },
  lose() {
    if (!enabled || !ctx) return
    const t = ctx.currentTime + .05, s = .32
    ;[67, 66, 65, 64].forEach((m, k) => tone(master, t + k * s, m, s * (k === 3 ? 3 : 1), { type: 'sawtooth', peak: .11, a: .02, d: .1, sus: .7, r: .3, cutoff: 1600, detune: k === 3 ? -20 : 0 }))
  },
}

// Records `seconds` of a track (or a jingle) offline, for previews and checks. Returns an AudioBuffer.
export async function renderPreview(name, seconds = 20) {
  const saved = { ctx, master, noiseBuf }
  ctx = new OfflineAudioContext(2, Math.ceil(44100 * seconds), 44100)
  noiseBuf = null
  master = ctx.createGain(); master.gain.value = .9
  const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination)
  try {
    if (name === 'win' || name === 'lose') {
      const was = enabled; enabled = true; music[name](); enabled = was
    } else {
      const song = SONGS[name], bus = ctx.createGain(), s = 60 / song.bpm / 4
      bus.gain.value = VOLUME[name]; bus.connect(master)
      for (let i = 0, t = .05; t < seconds - .5; i++, t += s) song.step(bus, t, i, s)
    }
    return await ctx.startRendering()
  } finally {
    ({ ctx, master, noiseBuf } = saved)
  }
}
