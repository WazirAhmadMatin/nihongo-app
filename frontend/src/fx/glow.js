// Short touches of light on one element: a light that runs around the right answer, and one that follows
// each stroke of a kanji the learner writes. Plain WebGL. All of them share one small canvas over the
// element (a phone allows few WebGL canvases, and a shader is slow to compile the first time).
// Loaded only on phones that pass canFireworks(), through spark.js.

import { strike } from './capable'

const ROOM = 26                // px around the element for the glow
const POINTS = 17              // of a stroke's line
const SLOW_FRAME = 34          // ms on average: too slow, no more of these until the app is opened again

const VS = `
attribute vec2 corner; uniform vec4 box; uniform vec2 page; varying vec2 at;
void main() { at = mix(box.xy, box.zw, corner); gl_Position = vec4(at.x / page.x * 2. - 1., 1. - at.y / page.y * 2., 0., 1.); }`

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

const COLORS = {               // settles into, starts as
  dark: [[.12, .83, .72], [1, .82, .36]],
  light: [[.02, .62, .55], [.95, .62, .05]],
}
const isDark = () => document.documentElement.dataset.theme === 'dark'

let pane = null                // the shared canvas and its programs
let lost = false

function open() {
  if (pane || lost) return pane
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) { lost = true; return null }
  canvas.addEventListener('webglcontextlost', () => { stop(); pane = null; lost = true })
  const make = fs => {
    const p = gl.createProgram()
    for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
    }
    gl.bindAttribLocation(p, 0, 'corner'); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader')
    const seen = {}
    return { p, at: name => (name in seen ? seen[name] : (seen[name] = gl.getUniformLocation(p, name))) }
  }
  try {
    const programs = { around: make(AROUND), along: make(ALONG) }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.BLEND)
    const room = document.createElement('div')               // cuts it at the edges of the page, which would otherwise shift sideways
    room.className = 'glow'
    room.setAttribute('aria-hidden', 'true')
    room.append(canvas)
    pane = { canvas, room, gl, programs, lights: [], raf: 0, el: null }
  } catch { lost = true }
  return pane
}
export const warm = () => { open() }

function stop() {
  if (!pane) return
  cancelAnimationFrame(pane.raf)
  pane.raf = 0; pane.lights = []; pane.el = null
  pane.room.remove()
}

// Lay the canvas over the element (in the page, so it scrolls with it)
function lay(el) {
  const r = el.getBoundingClientRect(), { canvas, gl } = pane
  const w = r.width + ROOM * 2, h = r.height + ROOM * 2, dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  if (pane.w !== w || pane.h !== h) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
  }
  const dark = isDark()
  Object.assign(pane, { el, w, h, dark })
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
    if (t < from) continue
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
  let last = 0, frames = 0, spent = 0
  pane.t = 0
  const tick = now => {
    const ms = last ? now - last : 0
    last = now
    if (frames++ > 2) spent += ms
    pane.t += Math.min(ms, 50) / 1000
    pane.lights = pane.lights.filter(l => pane.t < l.from + l.lasts)
    if (!pane.lights.length || document.hidden) {
      if (frames > 12 && spent / (frames - 3) > SLOW_FRAME) { lost = true; strike() }
      stop()
      return
    }
    drawAt(pane.t)
    pane.raf = requestAnimationFrame(tick)
  }
  pane.raf = requestAnimationFrame(tick)
}

export function around(el) {
  if (lost || !open()) return
  stop(); lay(el)
  const { w, h } = pane, rtl = getComputedStyle(el).direction === 'rtl'
  const corner = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, h / 2 - ROOM)
  pane.lights = [{
    kind: 'around', from: 0, lasts: .95, box: [0, 0, w, h],
    set(gl, at) {
      gl.uniform4f(at('button'), ROOM, ROOM, w - ROOM, h - ROOM)
      gl.uniform1f(at('corner'), corner); gl.uniform1f(at('way'), rtl ? -1 : 1)
    },
  }]
  play()
}

// lines: for each stroke, POINTS points from 0 to 1 across the element. The last one was just written;
// `whole`: it completes the kanji, so all of them light up.
export function along(el, lines, whole) {
  if (lost || !open()) return
  if (pane.el !== el || !pane.raf) { stop(); lay(el) }
  const { w, h } = pane, now = pane.raf ? pane.t : 0
  const light = (line, from, sweep) => {
    const pts = line.map(([x, y]) => [ROOM + x * (w - ROOM * 2), ROOM + y * (h - ROOM * 2)])
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), flat = new Float32Array(pts.flat())
    const long = pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)
    const takes = Math.min(.32, .1 + long / 900)
    return {
      kind: 'along', from, lasts: sweep ? 1.5 : takes + .7,
      box: [Math.min(...xs) - ROOM, Math.min(...ys) - ROOM, Math.max(...xs) + ROOM, Math.max(...ys) + ROOM],
      set(gl, at) {
        gl.uniform2fv(at('line'), flat); gl.uniform1f(at('takes'), takes)
        gl.uniform1f(at('sweep'), sweep ? 1 : 0); gl.uniform1f(at('tall'), h)
      },
    }
  }
  pane.lights.push(light(lines[lines.length - 1], now, false))
  if (whole) pane.lights.push(...lines.map(line => light(line, now + .3, true)))
  play()
}
