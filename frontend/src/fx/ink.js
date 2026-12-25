// Ink, three times: a reviewed card whose paper dissolves while its words float off as ink (tabs/ReviewTab.jsx), a drop
// that opens behind a tapped tab and is gone (App.jsx), and a word that comes up out of ink on its page. Plain WebGL; both share one canvas, one runs at a time.
// Loaded only on phones that pass canLights(), through spark.js.
import { pace, sharpness, strike } from './capable'

const ROOM = 34                // px around the card for the ink that leaves it
const CARD = .6, DROP = .55, RISE = .8   // seconds
const SLOW_FRAME = 50          // ms: too slow, no more ink until the app is opened again

const VS = 'attribute vec2 corner; varying vec2 uv; void main() { uv = corner; gl_Position = vec4(corner.x * 2. - 1., 1. - corner.y * 2., 0., 1.); }'
const HEAD = `
precision highp float;
varying vec2 uv; uniform vec2 size; uniform float now; uniform vec3 ink;
float rand(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(rand(i), rand(i + vec2(1., 0.)), f.x), mix(rand(i + vec2(0., 1.)), rand(i + vec2(1., 1.)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }`

// way: the side it goes to, as a swiped card would (right: known, left: again)
const CARD_FS = `${HEAD}
uniform sampler2D words; uniform vec4 paper; uniform vec3 sheet; uniform float round_, way;
void main() {
  vec2 p = uv * size, mid = (paper.xy + paper.zw) * .5, half_ = (paper.zw - paper.xy) * .5;
  float side = clamp((p.x - mid.x) * way / half_.x * .5 + .5, 0., 1.);
  float turn = cloud(p / 60.) * .34 + side * .66;                      // when this place lets go
  float gone = now * 1.75 - turn * 1.25;
  vec2 q = abs(p - mid) - half_ + round_;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - round_;
  float left = smoothstep(.5, -.5, d) * smoothstep(.03, -.03, gone);
  float rim = (exp(-gone * gone * 2600.) * .6 + exp(-gone * gone * 160.) * .2) * smoothstep(5., -8., d);         // wet ink where the paper ends
  float after = max(gone, 0.);
  vec2 drift = vec2(noise(p / 30. + now) - .5 + way * .35, noise(p / 34. + 5.) - .75) * after * 75.;
  vec4 word = vec4(0.);
  for (int i = 0; i < 9; i++) {
    float a = float(i) * 2.4, r = sqrt(float(i) / 9.) * after * 13.;
    word += texture2D(words, (p - drift + vec2(cos(a), sin(a)) * r) / size);
  }
  word /= 9.;
  float strong = word.a * (1. - smoothstep(0., .16, after)) * smoothstep(1., .75, now);
  vec3 color = word.a > 0. ? mix(word.rgb / max(word.a, .01), ink, smoothstep(0., .1, after)) : ink;
  vec4 c = vec4(sheet, 1.) * left;
  float wet = min(.85, rim) * smoothstep(1., .7, now);
  c = vec4(ink * wet, wet) + c * (1. - wet);
  gl_FragColor = vec4(color * strong, strong) + c * (1. - strong);
}`
const DROP_FS = `${HEAD}
uniform vec2 from; uniform float reach;
void main() {
  vec2 v = uv * size - from; float d = length(v);
  float edge = reach * (1. - pow(1. - now, 2.4)) * (.72 + .5 * cloud(v / 90. + from.x));
  float wave = d - edge;
  float body = smoothstep(26., -70., wave) * (.13 + .24 * exp(-wave * wave / 5000.));
  body *= (.7 + .6 * cloud(v / 40. - now)) * (1. - smoothstep(.35, 1., now));
  gl_FragColor = vec4(ink, 1.) * min(body, .5);
}`
// The words gather from drifting ink, from the first letter on, and end exactly where the page shows them
const RISE_FS = `${HEAD}
uniform sampler2D words; uniform vec4 paper;
void main() {
  vec2 p = uv * size;
  float turn = cloud(p / 40.) * .45 + clamp((p.x - paper.x) / max(paper.z - paper.x, 1.), 0., 1.) * .3;
  float k = smoothstep(0., 1., clamp(now * 1.7 + .06 - turn * .85, 0., 1.)), after = 1. - k;
  vec2 drift = (vec2(noise(p / 26. + now), noise(p / 26. + 9. - now)) - .5) * after * 46.;
  vec4 word = vec4(0.);
  float spin = rand(floor(p * 2.)) * 6.28;                              // grain, not stripes
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.4 + spin, r = sqrt(float(i) / 12.) * after * 17.;
    word += texture2D(words, (p - drift + vec2(cos(a), sin(a)) * r) / size);
  }
  word /= 12.;
  vec3 color = mix(word.rgb / max(word.a, .01), ink, after * .85);
  float strong = word.a * smoothstep(0., .25, k);
  gl_FragColor = vec4(color * strong, strong);
}`

const rgb = css => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = css; return [1, 3, 5].map(i => parseInt(c.fillStyle.slice(i, i + 2), 16) / 255) }
const themed = name => rgb(getComputedStyle(document.documentElement).getPropertyValue(name).trim())

let pane = null, lost = false, breaks = 0, fault = ''
function open() {
  if (pane || lost) return pane
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) { fault = 'no canvas'; lost = true; return null }
  // a phone takes the canvas away while another app is open: the next tap makes a new one
  canvas.addEventListener('webglcontextlost', () => { if (pane?.canvas === canvas) { stop(); pane = null } lost = ++breaks > 5 })
  const make = fs => {
    const p = gl.createProgram()
    for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
    }
    gl.bindAttribLocation(p, 0, 'corner'); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader')
    return { p, at: name => gl.getUniformLocation(p, name) }
  }
  try {
    const programs = { card: make(CARD_FS), drop: make(DROP_FS), rise: make(RISE_FS) }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    canvas.setAttribute('aria-hidden', 'true')
    pane = { canvas, gl, programs, raf: 0 }
  } catch (e) { fault = e.message; lost = true }
  return pane
}
export const warm = () => { open() }
export const trouble = () => { open(); return fault }

function stop() {
  if (!pane) return
  cancelAnimationFrame(pane.raf); pane.raf = 0
  pane.canvas.remove()
  pane.done?.(); pane.done = null
}
function run(program, lasts, box, dpr, set, into = document.body) {
  const { canvas, gl, programs } = pane, { p, at } = programs[program]
  canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr)
  Object.assign(canvas.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.useProgram(p); gl.uniform2f(at('size'), box.width, box.height); set(gl, at)
  const clock = at('now')
  const draw = k => { gl.uniform1f(clock, k); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
  draw(0)
  into.append(canvas)
  const speed = pace(SLOW_FRAME, 40, 4)
  let last = 0, t = 0
  const tick = now => {
    const ms = last ? now - last : 0
    last = now
    speed.slow(ms)
    t += Math.min(ms, 34) / 1000                             // the next screen is being built meanwhile: a slow frame waits, not jumps
    if (t >= lasts || document.hidden) { if (speed.wasSlow()) { lost = true; strike() } stop(); return }
    draw(t / lasts)
    pane.raf = requestAnimationFrame(tick)
  }
  pane.raf = requestAnimationFrame(tick)
}

// The words of an element, where the browser put them: Japanese letter by letter, other writing word by word, so Persian stays joined
function wordsOf(card, box, dpr) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr)
  const c = canvas.getContext('2d')
  c.scale(dpr, dpr)
  const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), range = document.createRange()
  for (let node; (node = walk.nextNode());) {
    const style = getComputedStyle(node.parentElement)
    if (style.visibility === 'hidden' || !node.data.trim()) continue
    c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    c.fillStyle = style.color; c.direction = style.direction; c.textAlign = 'left'
    for (const m of node.data.matchAll(/[\u3000-\u9fff\uff00-\uffef]|[^\s\u3000-\u9fff\uff00-\uffef]+/g)) {
      range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length)
      const r = range.getClientRects()[0]
      if (!r?.width) continue
      const f = c.measureText(m[0])                           // its line box is the font's own height
      c.fillText(m[0], r.left - box.left, r.top - box.top + (r.height - f.fontBoundingBoxAscent - f.fontBoundingBoxDescent) / 2 + f.fontBoundingBoxAscent)
    }
  }
  return canvas
}

// The card goes, the next one is already under it. grade: 0 again … 3 easy. True: it is on its way, so the card itself can leave at once
export function card(el, grade) {
  if (lost || !open()) return false
  stop()
  const r = el.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), style = getComputedStyle(el)
  const box = { left: r.left - ROOM, top: r.top - ROOM, width: r.width + ROOM * 2, height: r.height + ROOM * 2 }
  const { canvas, gl } = pane
  canvas.className = 'fx-ink is-card'
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wordsOf(el, box, dpr))
  run('card', CARD, box, sharpness(1.5), (_, at) => {
    const sheet = rgb(style.backgroundColor), ink = themed(grade === 0 ? '--coral' : grade === 1 ? '--sun' : '--accent')
    gl.uniform3fv(at('ink'), ink.map((c, i) => c * .7 + sheet[i] * .3))           // thinned: a missed card is no wound
    gl.uniform3fv(at('sheet'), sheet); gl.uniform4f(at('paper'), ROOM, ROOM, ROOM + r.width, ROOM + r.height)
    gl.uniform1f(at('round_'), parseFloat(style.borderTopLeftRadius) || 0); gl.uniform1f(at('way'), grade === 0 ? -1 : 1)
  })
  return true
}

// A drop of ink opens from the tapped tab, over the screen that comes in: thin enough to read through
export function drop(el) {
  if (lost || !open()) return
  stop()
  const r = el.getBoundingClientRect(), box = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
  pane.canvas.className = 'fx-ink'
  run('drop', DROP, box, .5, (gl, at) => {
    gl.uniform3fv(at('ink'), themed('--accent'))
    gl.uniform2f(at('from'), r.left + r.width / 2, r.top + r.height / 2)
    gl.uniform1f(at('reach'), Math.max(box.height, box.width) * .95)
  })
}

// el holds only the text. Its own letters are hidden until the ink has become them; the canvas lies inside it, so it
// moves with a sheet that is still sliding in. Returns how to end it early.
export function rise(el) {
  if (lost || !open() || pane.raf) return                      // a card or a tab is still at it: the word is simply there
  const font = getComputedStyle(el)
  if (!document.fonts.check(`${font.fontWeight} ${font.fontSize} ${font.fontFamily}`, el.textContent)) return
  el.classList.add('fx-risen')                                 // before measuring: it ends the element's own entrance
  const r = el.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2)
  const range = document.createRange(); range.selectNodeContents(el)
  const t = range.getBoundingClientRect(), pad = 26
  if (!t.width) return
  const box = { left: t.left - pad, top: t.top - pad, width: t.width + pad * 2, height: t.height + pad * 2 }
  const { canvas, gl } = pane
  canvas.className = 'fx-ink is-in'
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, wordsOf(el, box, dpr))
  el.classList.add('fx-rising')
  const done = () => el.classList.remove('fx-rising')
  pane.done = done
  run('rise', RISE, { ...box, left: box.left - r.left - el.clientLeft, top: box.top - r.top - el.clientTop }, dpr, (_, at) => {
    gl.uniform3fv(at('ink'), themed('--accent')); gl.uniform4f(at('paper'), pad, pad, pad + t.width, pad + t.height)
  }, el)
  return () => { if (pane?.done === done) stop() }
}
