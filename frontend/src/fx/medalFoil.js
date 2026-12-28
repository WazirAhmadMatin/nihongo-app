// The earned medals on the shelf shine like foil: a light runs over all of them when the shelf opens, then it follows the
// finger and the lean of the phone; at rest one of them twinkles every few seconds. On a medal still locked a light runs
// round the rim as far as the learner has come. Plain WebGL, one canvas over the whole panel, which
// never catches a tap. Loaded only on phones that pass canLights(), through useMedalFoil.
import { canLights, pace, sharpness, strike } from './capable'
import { onFinger, onTilt } from './hand'
import { FOIL, REFUSED, TOOLS, lookOf } from './medalGlsl'

const SLOW_FRAME = 50
const FACE = [50, 49, 47.5]            // the medal in the drawing of BadgeArt: middle, and the unit of its outlines (frames.js)
const REACH = 1.45                     // how far the drawing reaches in that unit
const SHAPES = { bronze: 0, gold: 1, sakura: 2, silver: 3 }
const QUIET = [3500, 6500]             // ms between two twinkles
const VIEW = [-8, -10, 116]            // that drawing's left, top and width
const WAVE = .0018                     // s per px: how late the first light reaches a medal further down
const PASS = 1.1                       // s for the light to cross one medal

// `spot` must not be the name of a uniform (see glow.js)
const VS = `
attribute vec2 spot; uniform vec3 disc; uniform vec2 page; varying vec2 at;
void main() { at = spot; vec2 p = disc.xy + vec2(spot.x, -spot.y) * disc.z; gl_Position = vec4(p.x / page.x * 2. - 1., 1. - p.y / page.y * 2., 0., 1.); }`
const FS = `
precision highp float;
varying vec2 at; uniform float now, lean, sweep, rainbow, power, shape, far; uniform vec3 tint;
${TOOLS}${FOIL}
// how far inside the frame, the same outlines as in frames.js
float within(vec2 p) {
  float r = length(p), a = atan(p.x, p.y);
  if (shape < .5) return .96 + .05 * pow(abs(cos(9. * a)), .6) - r;
  if (shape < 1.5) { float c = abs(cos(8. * a)); return .93 + .17 * c * c * c - r; }
  if (shape < 2.5) return .9 + .2 * sqrt(abs(cos(2.5 * a))) - r;
  float t = max(0., (.78 - p.y) / 2.18);
  return min(1.02 * (1. - t * t * t) - abs(p.x), min(.93 - p.y, p.y + 1.38));
}
void main() {
  vec2 p = at * ${REACH};
  float r = length(p);
  if (far > 0.) {                                                // locked: the way so far, clockwise from the top
    float a = mod(atan(p.x, p.y), 6.2832) / 6.2832, end = far * min(1., now * 1.3), e = r - .895;
    float line = exp(-e * e * 900.) * step(a, end) * (.35 + .65 * exp(-(end - a) * 9.));
    vec2 v = p - .895 * vec2(sin(end * 6.2832), cos(end * 6.2832));
    float light = min(1., line + exp(-dot(v, v) * 260.) + .35 * exp(-dot(v, v) * 30.)) * power;
    gl_FragColor = vec4(mix(tint, vec3(1.), exp(-dot(v, v) * 200.)), 1.) * light;
    return;
  }
  float run = dot(p, vec2(.86, -.5)) / 1.1, band = bell((run - sweep) * 3.2);
  float rim = smoothstep(.02, .08, within(p)) * smoothstep(.83, .87, r);
  float light = min(.9, band * .6 + glitter(p * 7. + 11., now, lean) * .9) * rim;
  gl_FragColor = (vec4(mix(tint, vec3(1.), .55), 1.) * light + foil(p / .79, now, lean, sweep, tint, rainbow)) * power;
}`

function build(canvas) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) throw new Error('no canvas')
  const p = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
  }
  gl.bindAttribLocation(p, 0, 'spot'); gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'refused')
  gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const u = Object.fromEntries(['disc', 'page', 'now', 'lean', 'sweep', 'rainbow', 'power', 'tint', 'shape', 'far'].map(n => [n, gl.getUniformLocation(p, n)]))
  return { gl, u, end: () => gl.getExtension('WEBGL_lose_context')?.loseContext() }
}

// For the owner's page: what this phone refuses, '' when nothing
export function trouble() {
  try { build(document.createElement('canvas')).end(); return localStorage.getItem(REFUSED) || '' } catch (e) { return e.message }
}

// Lays the light over the earned medals in `host`; returns how to take it away
export function foilMedals(host) {
  if (!canLights() || !host.querySelector('[data-medal], [data-far]')) return () => {}
  const canvas = document.createElement('canvas')
  canvas.className = 'medal-foil'
  canvas.setAttribute('aria-hidden', 'true')
  let pen
  try { pen = build(canvas) } catch { return () => {} }
  const { gl, u } = pen, speed = pace(SLOW_FRAME, 40)
  let medals = [], w = 0, h = 0, raf = 0, nap = 0, last = 0, t = 0, over = false
  let lean = 0, tilt = 0, tilted = 0                    // how far the phone leans, smoothed; and for how long that still shines
  let finger = [0, 0], touched = 0, latest = 0

  function measure() {
    const box = host.getBoundingClientRect(), dpr = sharpness(1.5)
    w = host.clientWidth; h = host.clientHeight
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
    medals = [...host.querySelectorAll('[data-medal], [data-far]')].map(el => {
      const r = el.getBoundingClientRect(), k = r.width / VIEW[2]
      const x = r.left - box.left - host.clientLeft + (FACE[0] - VIEW[0]) * k, y = r.top - box.top - host.clientTop + (FACE[1] - VIEW[1]) * k
      return { x, y, r: FACE[2] * REACH * k, from: (x * .6 + y) * WAVE, far: Number(el.dataset.far || 0),
        shape: SHAPES[el.dataset.tier] ?? 0, look: lookOf(el.dataset.medal, el.dataset.tier) }
    })
    latest = Math.max(0, ...medals.map(m => m.from + (m.far ? 2.4 : PASS)))
  }
  function draw() {
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(u.page, w, h); gl.uniform1f(u.now, t)
    const top = host.getBoundingClientRect().top
    for (const m of medals) {
      if (top + m.y + m.r < 0 || top + m.y - m.r > window.innerHeight) continue
      gl.uniform3f(u.disc, m.x, m.y, m.r); gl.uniform3fv(u.tint, m.look.tint); gl.uniform1f(u.shape, m.shape); gl.uniform1f(u.far, m.far)
      if (m.far) {
        const age = t - m.from
        if (age <= 0 || age > 2.4) continue
        gl.uniform1f(u.now, age); gl.uniform1f(u.power, Math.min(1, age * 6, (2.4 - age) * 1.6))
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
        gl.uniform1f(u.now, t)
        continue
      }
      const pass = (t - m.from) / PASS, first = pass > 0 && pass < 1 ? Math.sin(pass * Math.PI) : 0
      const dx = (finger[0] - m.x) / 90, dy = (finger[1] - m.y) / 90, near = Math.exp(-dx * dx - dy * dy) * Math.min(1, touched)
      const byTilt = Math.min(1, tilted) * .9, power = Math.max(Math.sqrt(first), near, byTilt)
      if (power < .01) continue
      const turn = near > byTilt ? Math.max(-1, Math.min(1, dx)) : tilt
      gl.uniform1f(u.rainbow, m.look.rainbow)
      gl.uniform1f(u.power, power); gl.uniform1f(u.lean, turn)
      gl.uniform1f(u.sweep, first > .01 ? -1.7 + 3.4 * pass : turn * 1.1)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
  function tick(now) {
    const ms = last ? now - last : 16
    last = now
    if (speed.slow(ms)) { strike(); end(); return }
    const s = Math.min(ms, 60) / 1000
    t += s; touched = Math.max(0, touched - s); tilted = Math.max(0, tilted - s)
    tilt += (lean - tilt) * Math.min(1, s * 7)
    draw()
    raf = t < latest || touched || tilted ? requestAnimationFrame(tick) : 0
    if (!raf) doze()
  }
  // at rest nothing is drawn; now and then the light passes over one medal
  function doze() {
    clearTimeout(nap)
    nap = setTimeout(() => {
      const own = medals.filter(m => !m.far), m = own[Math.floor(Math.random() * own.length)]
      if (!m || document.hidden) return
      m.from = t; latest = t + PASS
      start()
    }, QUIET[0] + Math.random() * (QUIET[1] - QUIET[0]))
  }
  const start = () => { if (!raf && !over && !document.hidden) { last = 0; raf = requestAnimationFrame(tick) } }
  const seen = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; clearTimeout(nap) } else start() }
  const offFinger = onFinger((x, y) => {
    const r = host.getBoundingClientRect()
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return
    finger = [x - r.left - host.clientLeft, y - r.top - host.clientTop]; touched = 1.6
    start()
  })
  let shone = 0
  const offTilt = onTilt(side => { lean = side; if (Math.abs(side - shone) > .06) { shone = side; tilted = 1.8; start() } })
  const resized = new ResizeObserver(() => { const were = medals.map(m => m.from); measure(); medals.forEach((m, i) => { m.from = were[i] ?? m.from }); draw() })
  function end() {
    if (over) return
    over = true
    cancelAnimationFrame(raf); clearTimeout(nap)
    offFinger(); offTilt(); resized.disconnect()
    document.removeEventListener('visibilitychange', seen)
    canvas.remove(); pen.end()
  }
  canvas.addEventListener('webglcontextlost', end)          // the medals under it are complete without it
  document.addEventListener('visibilitychange', seen)
  measure()
  host.append(canvas)
  resized.observe(host)
  start()
  return end
}
