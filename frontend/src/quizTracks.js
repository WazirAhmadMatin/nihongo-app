// 24 quiz tracks, written by a small composer from fixed seeds: 6 for each of 4 stress tiers.
//   tier 1 focused     ~112–124 BPM  dorian / mixolydian / minor, light drums
//   tier 2 competitive ~128–140 BPM  minor / dorian, driving drums
//   tier 3 tense       ~145–158 BPM  harmonic minor / phrygian, ticking clock
//   tier 4 panic       ~165–180 BPM  phrygian / harmonic minor, frantic drums, alarm stabs
// Each track is { name, tier, bpm, step(bus, t, i, s, kit, urgent) }: one 16th-note step per call,
// using the instruments in music.js (kit). `urgent` (the question's timer is nearly out) adds a fast tick.

const SCALES = {
  aeolian:    [0, 2, 3, 5, 7, 8, 10],
  dorian:     [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  harmonic:   [0, 2, 3, 5, 7, 8, 11],
  phrygian:   [0, 1, 3, 5, 7, 8, 10],
}

// chord progressions as scale degrees (0 = i), one chord per bar
const PROGS = [
  [0, 5, 6, 4], [0, 3, 4, 0], [0, 5, 3, 4], [0, 6, 5, 4],
  [0, 0, 5, 6], [0, 3, 5, 4], [0, 1, 0, 6], [0, 4, 5, 3],
]

// bass: semitone offsets from the chord root per 16th (null = rest)
const BASS = {
  oct8:    [0, null, 12, null, 0, null, 12, null, 0, null, 12, null, 0, null, 12, null],
  gallop:  [0, null, 0, 0, 0, null, 0, 0, 0, null, 0, 0, 12, null, 7, null],
  syncop:  [0, null, null, 0, null, null, 0, null, 0, null, 12, null, 0, null, 7, null],
  pulse16: [0, 0, 0, 0, 0, 0, 12, 0, 0, 0, 0, 0, 0, 0, 12, 0],
  walk:    [0, null, null, null, 7, null, null, null, 12, null, null, null, 7, null, 5, null],
}
// arpeggio: index into the chord tones [root, third, fifth, octave, …] per 16th (null = rest)
const ARPS = {
  up:      [0, 1, 2, 3],
  updown:  [0, 1, 2, 3, 2, 1],
  broken:  [0, 2, 1, 3, 2, 4],
  offbeat: [null, null, 'chord', null],
  run:     [0, 1, 2, 3, 4, 5, 4, 3],
}
// drums per 16th: k = kick, s = snare, h = hat (lower case quieter), o = open hat
const DRUMS = {
  half:  ['k', '', 'h', '', 'h', '', 'h', '', 's', '', 'h', '', 'h', 'k', 'h', ''],
  four:  ['k', '', 'h', '', 'ks', '', 'h', '', 'k', '', 'h', '', 'ks', '', 'h', 'o'],
  break: ['k', '', 'h', 'k', 's', '', 'h', '', 'h', 'k', 'k', '', 's', '', 'h', 'h'],
  dnb:   ['k', 'h', 'h', 'h', 's', 'h', 'h', 'k', 'h', 'h', 'k', 'h', 's', 'h', 'h', 'h'],
  blast: ['k', 'h', 'k', 'h', 'ks', 'h', 'k', 'h', 'k', 'h', 'k', 'h', 'ks', 'h', 'k', 's'],
}

const TIERS = {
  1: { bpm: [112, 124], scales: ['dorian', 'mixolydian', 'aeolian'], bass: ['walk', 'oct8', 'syncop'], arp: ['up', 'updown', 'offbeat'],
       drums: ['half', 'four'], lead: .30, leadWave: ['triangle', 'square'], arpWave: 'triangle', extras: [] },
  2: { bpm: [128, 140], scales: ['aeolian', 'dorian'], bass: ['oct8', 'syncop', 'gallop'], arp: ['up', 'broken', 'updown'],
       drums: ['four', 'break'], lead: .42, leadWave: ['square', 'sawtooth'], arpWave: 'square', extras: [] },
  3: { bpm: [145, 158], scales: ['harmonic', 'phrygian', 'aeolian'], bass: ['gallop', 'oct8', 'pulse16'], arp: ['broken', 'run', 'up'],
       drums: ['dnb', 'four', 'break'], lead: .52, leadWave: ['sawtooth', 'square'], arpWave: 'square', extras: ['tick'] },
  4: { bpm: [165, 180], scales: ['phrygian', 'harmonic'], bass: ['pulse16', 'gallop'], arp: ['run', 'broken'],
       drums: ['blast', 'dnb'], lead: .62, leadWave: ['sawtooth'], arpWave: 'sawtooth', extras: ['tick', 'alarm'] },
}

const NAMES = {
  1: ['Morning Drill', 'Flashcard Breeze', 'Kana Hop', 'Tea Break Sprint', 'Notebook Groove', 'Sakura Steps'],
  2: ['Speed Round', 'Rival Desk', 'Shinkansen Rush', 'Arcade Kanji', 'Top Score', 'Neko Racer'],
  3: ['Clock Is Ticking', 'Exam Hall', 'Red Pen', 'Last Train', 'Kanji Storm', 'Pressure Point'],
  4: ['Final Boss', 'Ten Seconds Left', 'N1 Nightmare', 'Panic Button', 'Overtime', 'Sudden Death'],
}

function rng(seed) {             // mulberry32: same seed, same song
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pickOf = (r, a) => a[Math.floor(r() * a.length)]

// Every track in a tier gets its own mix of scale, bass, arpeggio and drums (no two alike),
// taken from a seeded shuffle of all the combinations the tier allows.
function combos(tier) {
  const T = TIERS[tier], all = []
  for (const sc of T.scales) for (const b of T.bass) for (const a of T.arp) for (const d of T.drums) all.push([sc, b, a, d])
  const r = rng(tier * 7919)
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [all[i], all[j]] = [all[j], all[i]] }
  // spread them out: take combos that share as little as possible with the ones already taken
  const out = []
  while (out.length < 6 && all.length) {
    let best = 0, bestScore = Infinity
    all.forEach((c, i) => {
      const score = out.reduce((n, o) => n + c.filter((x, j) => x === o[j]).length ** 2, 0)
      if (score < bestScore) { best = i; bestScore = score }
    })
    out.push(all.splice(best, 1)[0])
  }
  return out
}
const MIX = { 1: combos(1), 2: combos(2), 3: combos(3), 4: combos(4) }

function compose(tier, k) {
  const T = TIERS[tier], r = rng(tier * 1009 + k * 97 + 7)
  const bpm = Math.round(T.bpm[0] + (k + r() * .9) * (T.bpm[1] - T.bpm[0]) / 6)   // spread across the tier's range
  const [scaleName, ...parts] = MIX[tier][k]
  const scale = SCALES[scaleName]
  const root = 45 + ((k * 5 + tier * 2) % 7)          // A2 … D#3, different keys within a tier
  const prog = PROGS[(k * 3 + tier) % PROGS.length]   // six different progressions per tier
  const [bass, arp, drums] = [BASS[parts[0]], ARPS[parts[1]], DRUMS[parts[2]]]
  pickOf(r, T.leadWave)                               // (keeps the random stream the same length)
  const leadWave = pickOf(r, T.leadWave)
  const deg = d => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7)
  const chordTones = d => [0, 2, 4, 7, 9, 11].map(x => deg(d + x) - deg(d))      // root, 3rd, 5th, octave…

  // lead: a 2-bar motif, repeated and varied (A A' B A), on scale degrees around the 5th octave
  const motif = Array.from({ length: 32 }, (_, i) => r() < T.lead * (i % 4 === 0 ? 1.6 : i % 2 ? .6 : 1) ? Math.floor(r() * 9) - 1 : null)
  const answer = motif.map(n => n == null ? null : n + (r() < .5 ? 2 : -1))
  const lead = [...motif, ...answer, ...motif.map(n => n == null ? null : n + 4), ...motif]      // 128 steps = 8 bars

  return {
    name: NAMES[tier][k], tier, bpm,
    about: `${scaleName}, ${parts.join('/')}, prog ${prog.join('-')}`,
    step(bus, t, i, s, kit, urgent) {
      const bar = Math.floor(i / 16) % prog.length, inBar = i % 16, phrase = Math.floor(i / 128) % 2
      const d = prog[bar], chordRoot = root + deg(d)
      const tones = chordTones(d)
      // bass
      const b = bass[inBar]
      if (b != null) kit.tone(bus, t, chordRoot + b, s * (tier >= 3 ? .9 : 1.6),
        { type: tier >= 3 ? 'sawtooth' : 'square', peak: .07, a: .004, d: .07, sus: .4, r: .05, cutoff: 700 + tier * 150 })
      // arpeggio / chord stabs
      const a = arp[i % arp.length]
      if (a === 'chord') tones.slice(0, 3).forEach(x => kit.tone(bus, t, chordRoot + 24 + x, s * 1.2,
        { type: T.arpWave, peak: .03, a: .004, d: .08, sus: .3, r: .06, cutoff: 3000 }))
      else if (a != null) kit.tone(bus, t, chordRoot + 24 + tones[a % tones.length] + (inBar >= 8 && tier >= 2 ? 12 : 0), s * .8,
        { type: T.arpWave, peak: .022 + tier * .002, a: .003, d: .05, sus: .2, r: .04, cutoff: 2800 + tier * 300 })
      // drums
      const hit = drums[inBar]
      if (hit.includes('k')) kit.kick(bus, t, .42)
      if (hit.includes('s')) kit.noise(bus, t, .13, { peak: .13, bp: 2200 })
      if (hit === 'h') kit.noise(bus, t, .03, { peak: .02 })
      if (hit === 'o') kit.noise(bus, t, .18, { peak: .03, hp: 7000 })
      // lead (second half of each 16-bar cycle in calmer tiers, always in tier 4)
      const n = lead[i % 128]
      if (n != null && (phrase === 1 || tier >= 4)) kit.tone(bus, t, root + 24 + deg(n), s * 1.4,
        { type: leadWave, peak: .028, a: .005, d: .1, sus: .5, r: .08, cutoff: 2400 + tier * 200, detune: tier >= 4 ? 8 : 0 })
      // extras
      if ((T.extras.includes('tick') || urgent) && inBar % (urgent ? 1 : 2) === 0)
        kit.tone(bus, t, 96 + (inBar % 4 === 0 ? 0 : -5), .02, { type: 'square', peak: urgent ? .035 : .016, a: .001, d: .01, sus: .1, r: .02, cutoff: 9000 })
      if (T.extras.includes('alarm') && inBar === 0 && bar % 2 === 1)
        [0, 6].forEach(x => kit.tone(bus, t, chordRoot + 36 + x, s * 6, { type: 'square', peak: .02, a: .01, d: .1, sus: .7, r: .1, cutoff: 2500, detune: 15 }))
      if (inBar === 0 && bar === 0) kit.noise(bus, t, .6, { peak: .05, hp: 5000 })              // crash at the top
      if (tier >= 2 && i % 128 >= 120) kit.noise(bus, t, .08, { peak: .01 + (i % 128 - 120) * .006, hp: 3000 })   // riser into the loop
    },
  }
}

export const QUIZ_TRACKS = [1, 2, 3, 4].flatMap(tier => [0, 1, 2, 3, 4, 5].map(k => compose(tier, k)))

// How stressful a quiz should sound, 1–4, from its settings.
// The panic tracks (tier 4) are only for 5 seconds per question. Every other quiz gets
// the normal tracks (tiers 1–3): calmer or more tense with the time, level and quiz type.
export function stressTier({ timeLimit = 0, level = null, mode = 'meaning' } = {}) {
  if (timeLimit === 5) return 4
  const time = { 0: 0, 30: 0, 20: 1, 10: 2 }[timeLimit] ?? 1
  const lvl = { N5: 0, N4: 0, N3: 1, N2: 1.5, N1: 2 }[level] ?? 1
  const md = { meaning: 0, reverse: .5, reading: 1, cloze: 1 }[mode] ?? 0
  return Math.min(3, 1 + Math.floor((time + lvl + md) / 1.5))
}
