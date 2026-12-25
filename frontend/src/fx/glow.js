// Short touches of light: one that runs around the right answer, ink on a wrong one with a light that leads from it to
// the right one, sparks and hearts that rise, a light that follows each stroke of a kanji the learner writes, and the
// waves of a voice around its button. Plain WebGL. All of them share one canvas over the elements they belong to
// (a phone allows few WebGL canvases, and a shader is slow to compile the first time).
// Loaded only on phones that pass canLights(), through spark.js.

import { pace, sharpness, strike } from './capable'

const ROOM = 26                // px around the element for the glow
const POINTS = 17              // of a stroke's line
const SLOW_FRAME = 50          // ms: too slow, no more of these until the app is opened again

// `place` must not be the name of a uniform below: Chrome on Android then refuses the whole program, a computer doesn't
const VS = `
attribute vec2 place; uniform vec4 box; uniform vec2 page; varying vec2 at;
void main() { at = mix(box.xy, box.zw, place); gl_Position = vec4(at.x / page.x * 2. - 1., 1. - at.y / page.y * 2., 0., 1.); }`

// The same rule as in lightTrails.js: on a dark page light is added, on a white one it is painted like ink
const HEAD = `
precision highp float;
varying vec2 at; uniform float now, paper; uniform vec3 first, last;
vec4 shine(vec3 color, float core, float glow) {
  float ink = min(1., core * .9 + glow * .5);
  return mix(vec4(color * (core + glow) + core * .5, 1.), vec4(color * ink, ink), paper);
}`

// Two lights leave the start side of the button, one along the top and one along the bottom, and meet at the other end
const AROUND = `${HEAD}
uniform vec4 button; uniform float corner, way;
void main() {
  vec2 mid = (button.xy + button.zw) * .5, half_ = (button.zw - button.xy) * .5, p = at - mid;
  vec2 q = abs(p) - half_ + corner;
  float d = abs(length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner);
  float along = clamp(p.x * way / half_.x * .5 + .5, 0., 1.);
  float age = now - along * .42, fade = 1. - smoothstep(.55, .95, now);
  float ahead = max(0., -age) * half_.x * 4.8;                  // px in front of the light: a round tip
  d = length(vec2(d, ahead)); age = max(age, 0.);
  float fresh = exp(-age * 9.), edge = max(0., 1. - d / ${ROOM}.);
  float swell = smoothstep(.42, .6, now);                       // they have met: the whole edge breathes out once
  float core = exp(-d * d / (1.4 + 2.6 * fresh)) * (.55 + .45 * fresh) * fade;
  float glow = (.35 + .8 * fresh + .35 * swell) * edge * edge / (1. + d * d / (22. + 130. * swell)) * fade;
  gl_FragColor = shine(mix(first, last, fresh), core, glow);
}`

// One stroke: a light runs along it; when the kanji is complete (sweep) light falls through all of it from the top
const ALONG = `${HEAD}
uniform vec2 line[${POINTS}]; uniform float takes, sweep, tall;
void main() {
  float d = 1e5, along = 0.;
  for (int i = 0; i < ${POINTS - 1}; i++) {
    vec2 a = line[i], b = line[i + 1] - a;
    float k = clamp(dot(at - a, b) / max(dot(b, b), 1e-4), 0., 1.), e = length(at - a - b * k);
    if (e < d) { d = e; along = (float(i) + k) / ${POINTS - 1}.; }
  }
  float age = now - mix(along * takes, at.y / tall * .45, sweep);
  float shown = smoothstep(-.05, .02, age);
  age = max(age, 0.);
  float fresh = exp(-age * mix(7., 4.5, sweep)), edge = max(0., 1. - d / ${ROOM}.);
  float core = exp(-d * d / 7.) * fresh * shown;
  float glow = .9 * edge * edge / (1. + d * d / 40.) * fresh * shown;
  gl_FragColor = shine(mix(last, first, smoothstep(0., .35, age)), core, glow);
}`

// A voice: waves leave the edge of its button, one after another, never quite even
const VOICE = `${HEAD}
uniform vec4 button; uniform float corner, power;
void main() {
  vec2 mid = (button.xy + button.zw) * .5, half_ = (button.zw - button.xy) * .5, p = at - mid, q = abs(p) - half_ + corner;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner, a = atan(p.y, p.x);
  float talk = .55 + .45 * sin(now * 7.3) * sin(now * 3.1 + 1.);         // louder and softer, like speech
  float core = 0., glow = 0.;
  for (int i = 0; i < 3; i++) {
    float k = fract(now * .8 + float(i) / 3.), r = 1. + k * 21.;
    float e = d - r - sin(a * 5. + now * 6. + float(i) * 2.) * 1.7 * talk * k, left = (1. - k) * (1. - k) * smoothstep(0., .12, k);
    core += exp(-e * e / 1.3) * left * .8; glow += .5 / (1. + e * e / 9.) * left * (.5 + .7 * talk);
  }
  float edge = step(-.5, d) * max(0., 1. - d / ${ROOM}.);
  gl_FragColor = shine(mix(first, last, .35 * talk), core * edge * power, glow * edge * power);
}`

// A wrong answer: a drop of ink opens in the button where the finger was, and dries up
const STAIN = `${HEAD}
uniform vec4 button; uniform float corner; uniform vec2 spot;
float rand(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(rand(i), rand(i + vec2(1., 0.)), f.x), mix(rand(i + vec2(0., 1.)), rand(i + vec2(1., 1.)), f.x), f.y);
}
void main() {
  vec2 mid = (button.xy + button.zw) * .5, half_ = (button.zw - button.xy) * .5, q = abs(at - mid) - half_ + corner;
  float inside = smoothstep(.5, -.5, length(max(q, 0.)) + min(max(q.x, q.y), 0.) - corner);
  vec2 v = at - spot;
  float cloud = noise(at / 26.) * .65 + noise(at / 11. + 4.) * .35;
  float open = 1. - pow(1. - min(now / .75, 1.), 3.);
  float edge = length(v) - open * (70. + 75. * cloud);
  float body = smoothstep(9., -34., edge) * .5 + .42 * exp(-edge * edge / 60.);
  float k = body * (.55 + .6 * cloud) * inside * (1. - smoothstep(.45, 1.1, now)) * smoothstep(0., .06, now);
  gl_FragColor = mix(vec4(first * k * .75, 1.), vec4(first, 1.) * min(k * .6, .5), paper);
}`

// Sparks (or little hearts) that rise from a place and go out on their way
const RISE = `${HEAD}
uniform vec2 from, wide; uniform float many, hearts, big, lasts, seed;
float rand(float n) { return fract(sin(n * 91.7 + seed) * 47453.5); }
float heart(vec2 p) {                                           // distance to a heart 1 high, its tip at 0
  p.x = abs(p.x);
  if (p.y + p.x > 1.) return length(p - vec2(.25, .75)) - .3536;
  vec2 a = p - vec2(0., 1.), b = p - .5 * max(p.x + p.y, 0.);
  return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y);
}
void main() {
  float core = 0., glow = 0., tint = 0.;
  for (int i = 0; i < 14; i++) {
    float n = float(i); if (n >= many) break;
    float life = lasts * (.45 + .25 * rand(n + 3.)), age = (now - (many > 1. ? rand(n) * (lasts - life) : 0.)) / life;
    if (age <= 0. || age >= 1.) continue;
    float up = 1. - (1. - age) * (1. - age);
    vec2 p = from + vec2((rand(n + 7.) - .5) * wide.x + sin(age * 5. + n * 2.) * 4. * age, -up * wide.y * (.6 + .4 * rand(n + 5.)));
    float size = big * (many > 1. ? .6 + .5 * rand(n + 9.) : 1.), left = smoothstep(0., .12, age) * (1. - smoothstep(.5, 1., age));
    float d = hearts > .5 ? heart(vec2(at.x - p.x, p.y - at.y) / size + vec2(0., .55)) * size : length(at - p) - size * .3;
    core += smoothstep(.8, -.8, d) * left; glow += .55 * left / (1. + max(d, 0.) * max(d, 0.) / (size * 1.6)) * max(0., 1. - d / 22.);
    tint = max(tint, left * rand(n + 11.) * step(d, 8.));
  }
  vec3 c = mix(first, last, tint * .6);
  float ink = min(1., core * .9 + glow * .35);
  gl_FragColor = mix(vec4(c * (core + glow), 1.), vec4(c * ink, ink), paper);
}`

const COLORS = {               // settles into, starts as
  dark: [[.12, .83, .72], [1, .82, .36]],
  light: [[.02, .62, .55], [.95, .62, .05]],
}
const WARM = { dark: [[1, .74, .3], [1, .93, .62]], light: [[.93, .55, .05], [1, .72, .1]] }       // sparks
const ROSE = { dark: [[1, .36, .45], [1, .62, .7]], light: [[.93, .22, .36], [1, .45, .55]] }      // hearts, and the ink of a wrong answer
const isDark = () => document.documentElement.dataset.theme === 'dark'

let pane = null                // the shared canvas and its programs
let lost = false, breaks = 0
const faults = []              // what this phone refused, for the owner's page

function open() {
  if (pane || lost) return pane
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) { faults.push('no canvas'); lost = true; return null }
  // a phone takes the canvas away while another app is open: the next tap makes a new one
  canvas.addEventListener('webglcontextlost', () => { if (pane?.canvas === canvas) { stop(); pane = null } lost = ++breaks > 5 })
  const make = (name, fs) => {
    const p = gl.createProgram()
    for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
    }
    gl.bindAttribLocation(p, 0, 'place'); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (!gl.isContextLost()) faults.push(`${name}: ${gl.getProgramInfoLog(p) || 'refused'}`); return null }       // the others still work
    const seen = {}
    return { p, at: name => (name in seen ? seen[name] : (seen[name] = gl.getUniformLocation(p, name))) }
  }
  try {
    const programs = { around: make('around', AROUND), along: make('along', ALONG), voice: make('voice', VOICE), stain: make('stain', STAIN), rise: make('rise', RISE) }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND)
    const room = document.createElement('div')               // cuts it at the edges of the page, which would otherwise shift sideways
    room.className = 'glow'
    room.setAttribute('aria-hidden', 'true')
    room.append(canvas)
    pane = { canvas, room, gl, programs, lights: [], raf: 0, els: [] }
  } catch (e) { faults.push(e.message); lost = true }
  return pane
}
export const warm = () => { open() }
export const trouble = () => { open(); return faults.join('; ') }

function stop() {
  if (!pane) return
  cancelAnimationFrame(pane.raf)
  pane.raf = 0; pane.lights = []; pane.els = []
  pane.room.remove()
}

// Lay the canvas over the elements (in the page, so it scrolls with them)
function lay(...els) {
  const rs = els.map(el => el.getBoundingClientRect()), { canvas, gl } = pane
  const r = { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)) }
  r.width = Math.max(...rs.map(r => r.right)) - r.left; r.height = Math.max(...rs.map(r => r.bottom)) - r.top
  const w = r.width + ROOM * 2, h = r.height + ROOM * 2, dpr = sharpness(1.5)
  if (pane.w !== w || pane.h !== h) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
  }
  const dark = isDark()
  Object.assign(pane, { els, w, h, dark, left: r.left - ROOM, top: r.top - ROOM })
  // something above may still open and push the elements down: the light goes with them. Their row is watched, as a button shakes
  const row = els[els.length - 1].parentElement, at = row.getBoundingClientRect()
  Object.assign(pane, { row, dx: r.left - ROOM - at.left, dy: r.top - ROOM - at.top })
  Object.assign(canvas.style, {
    left: `${r.left + window.scrollX - ROOM}px`, top: `${r.top + window.scrollY - ROOM}px`, width: `${w}px`, height: `${h}px`,
  })
  gl.clearColor(0, 0, 0, dark ? 1 : 0)
  gl.blendFunc(gl.ONE, dark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
  if (!pane.room.isConnected) document.body.append(pane.room)
}

export function drawAt(t) {
  const { gl, programs, w, h, dark } = pane
  gl.clear(gl.COLOR_BUFFER_BIT)
  for (const { kind, from, box, set } of pane.lights) {
    if (t < from || !programs[kind]) continue
    const { p, at } = programs[kind]
    gl.useProgram(p)
    gl.uniform4fv(at('box'), box); gl.uniform2f(at('page'), w, h)
    gl.uniform1f(at('now'), t - from); gl.uniform1f(at('paper'), dark ? 0 : 1)
    const [first, last] = COLORS[dark ? 'dark' : 'light']
    gl.uniform3fv(at('first'), first); gl.uniform3fv(at('last'), last)
    set(gl, at)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

function play() {
  if (pane.raf) return
  const speed = pace(SLOW_FRAME, 40, 3)
  let last = 0
  pane.t = 0
  const tick = now => {
    const ms = last ? now - last : 0
    last = now
    speed.slow(ms)
    pane.t += Math.min(ms, 50) / 1000
    pane.lights = pane.lights.filter(l => pane.t < l.from + l.lasts)
    if (!pane.lights.length || document.hidden || !pane.els.every(el => el.isConnected)) {
      if (speed.wasSlow()) { lost = true; strike() }
      stop()
      return
    }
    const at = pane.row.getBoundingClientRect()
    Object.assign(pane.canvas.style, { left: `${at.left + pane.dx + window.scrollX}px`, top: `${at.top + pane.dy + window.scrollY}px` })
    drawAt(pane.t)
    pane.raf = requestAnimationFrame(tick)
  }
  pane.raf = requestAnimationFrame(tick)
}

// Where an element lies on the canvas
const spotOf = el => { const r = el.getBoundingClientRect(); return [r.left - pane.left, r.top - pane.top, r.right - pane.left, r.bottom - pane.top] }
const cornerOf = (el, [, y, , b]) => Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, (b - y) / 2)

function ring(el, from) {
  const at4 = spotOf(el), corner = cornerOf(el, at4), rtl = getComputedStyle(el).direction === 'rtl'
  return {
    kind: 'around', from, lasts: .95, box: [at4[0] - ROOM, at4[1] - ROOM, at4[2] + ROOM, at4[3] + ROOM],
    set(gl, at) {
      gl.uniform4fv(at('button'), at4); gl.uniform1f(at('corner'), corner); gl.uniform1f(at('way'), rtl ? -1 : 1)
    },
  }
}
// what: { hearts, many, big, lasts, x, y (where on the element, 0 to 1), wide, high (px) }
function rise(el, from, { hearts = false, many = 9, big = 4, lasts = 1, x = .5, y = .5, wide, high = 40 }) {
  const [l, t, r, b] = spotOf(el), px = l + (r - l) * x, py = t + (b - t) * y, w = wide ?? r - l, seed = Math.random() * 50
  const [first, last] = (hearts ? ROSE : WARM)[pane.dark ? 'dark' : 'light']
  return {
    kind: 'rise', from, lasts, box: [px - w / 2 - 24, py - high - 24, px + w / 2 + 24, py + 24],
    set(gl, at) {
      gl.uniform3fv(at('first'), first); gl.uniform3fv(at('last'), last)
      gl.uniform2f(at('from'), px, py); gl.uniform2f(at('wide'), w, high); gl.uniform1f(at('many'), many)
      gl.uniform1f(at('hearts'), hearts ? 1 : 0); gl.uniform1f(at('big'), big); gl.uniform1f(at('lasts'), lasts); gl.uniform1f(at('seed'), seed)
    },
  }
}
function stain(el, tap) {
  const at4 = spotOf(el), corner = cornerOf(el, at4), [first] = ROSE[pane.dark ? 'dark' : 'light']
  const spot = tap ? [at4[0] + tap[0], at4[1] + tap[1]] : [(at4[0] + at4[2]) / 2, (at4[1] + at4[3]) / 2]
  return {
    kind: 'stain', from: 0, lasts: 1.1, box: at4,
    set(gl, at) {
      gl.uniform3fv(at('first'), first)
      gl.uniform4fv(at('button'), at4); gl.uniform1f(at('corner'), corner); gl.uniform2fv(at('spot'), spot)
    },
  }
}
// A light on its way from the wrong answer to the right one, in a bow
function lead(a, b, from) {
  const p = spotOf(a), q = spotOf(b), rtl = getComputedStyle(b).direction === 'rtl', side = rtl ? 1 : -1
  const x = rtl ? p[2] - 4 : p[0] + 4, y0 = (p[1] + p[3]) / 2, y1 = (q[1] + q[3]) / 2, x1 = rtl ? q[2] : q[0]
  const pts = Array.from({ length: POINTS }, (_, i) => {
    const k = i / (POINTS - 1), m = 1 - k
    return [m * m * x + 2 * m * k * (x + side * 24) + k * k * x1, m * m * y0 + 2 * m * k * (y0 + y1) / 2 + k * k * y1]
  })
  return stroke(pts, from, .34)
}
function stroke(pts, from, takes, sweep = false) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), flat = new Float32Array(pts.flat()), { h } = pane
  return {
    kind: 'along', from, lasts: sweep ? 1.5 : takes + .7,
    box: [Math.min(...xs) - ROOM, Math.min(...ys) - ROOM, Math.max(...xs) + ROOM, Math.max(...ys) + ROOM],
    set(gl, at) {
      gl.uniform2fv(at('line'), flat); gl.uniform1f(at('takes'), takes)
      gl.uniform1f(at('sweep'), sweep ? 1 : 0); gl.uniform1f(at('tall'), h)
    },
  }
}

// What one tap sets off arrives from several components in the same moment (the picked button, the right one, the
// heart that goes): they are put together, on one canvas.
let asks = null
export function ask(kind, el, more) {
  if (!asks) { asks = []; queueMicrotask(answer) }
  asks.push({ kind, el, more })
}
function answer() {
  const all = asks.filter(a => a.el?.isConnected), find = kind => all.find(a => a.kind === kind)
  asks = null
  if (!all.length || lost || !open()) return
  stop(); lay(...all.map(a => a.el))
  const wrong = find('wrong'), told = find('told'), right = find('right')
  for (const { kind, el, more } of all) {
    if (kind === 'wrong') pane.lights.push(stain(el, more))
    if (kind === 'rise') pane.lights.push(rise(el, 0, more))
  }
  if (right) {
    pane.lights.push(ring(right.el, 0))
    if (right.more >= 3) pane.lights.push(rise(right.el, .1, { many: Math.min(14, right.more * 2), y: .1, high: 30, big: 6.5, lasts: .95 }))    // several in a row
  }
  if (told) {
    if (wrong) pane.lights.push(lead(wrong.el, told.el, .22))
    pane.lights.push(ring(told.el, wrong ? .5 : 0))
  }
  play()
}

// lines: for each stroke, POINTS points from 0 to 1 across the element. The last one was just written;
// `whole`: it completes the kanji, so all of them light up.
export function along(el, lines, whole) {
  if (lost || !open()) return
  if (pane.els[0] !== el || !pane.raf) { stop(); lay(el) }
  const { w, h } = pane, now = pane.raf ? pane.t : 0
  const light = (line, from, sweep) => {
    const pts = line.map(([x, y]) => [ROOM + x * (w - ROOM * 2), ROOM + y * (h - ROOM * 2)])
    const long = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)
    return stroke(pts, from, Math.min(.32, .1 + long / 900), sweep)
  }
  pane.lights.push(light(lines[lines.length - 1], now, false))
  if (whole) pane.lights.push(...lines.map(line => light(line, now + .3, true)))
  play()
}

// Waves around the button while its voice plays. Returns how to end them: they fade in a moment.
export function voice(el) {
  if (lost || !open() || (pane.raf && pane.lights.some(l => l.kind !== 'voice'))) return () => {}       // the word is said right after the answer: its light goes first
  stop(); lay(el)
  const { w, h } = pane, style = getComputedStyle(el), corner = Math.min(parseFloat(style.borderTopLeftRadius) || 0, h / 2 - ROOM, w / 2 - ROOM)
  let ends = Infinity
  const light = {
    kind: 'voice', from: 0, lasts: 20, box: [0, 0, w, h],
    set(gl, at) {
      gl.uniform4f(at('button'), ROOM, ROOM, w - ROOM, h - ROOM); gl.uniform1f(at('corner'), corner)
      gl.uniform1f(at('power'), Math.min(1, pane.t * 5, Math.max(0, (ends - pane.t) * 4)))
    },
  }
  pane.lights = [light]
  play()
  return () => {
    if (!pane?.lights.includes(light)) return
    if (!el.isConnected) { stop(); return }
    ends = pane.t + .25; light.lasts = ends
  }
}
