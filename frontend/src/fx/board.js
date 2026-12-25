// The case board (grammar/Case.jsx) by lamplight: a warm lamp wanders over the cards, never far from the next clue,
// and light runs along the red string to it. Only the part of the board on screen is drawn, 30 times a second at
// most; it comes to rest after a while. One WebGL canvas draws two pictures: the string's light, which goes under
// the cards, and the lamp's, which goes over them. Loaded only on phones that pass canFireworks().
import { onFinger } from './hand'
import { strike } from './capable'

const RUNS = 25                // seconds until it rests; a touch or a scroll starts it again
const FRAME = 1000 / 31
const SLOW_FRAME = 60
const PINS = 32
const FINE = .5                 // pictures of light this soft need only half the pixels

const VS = 'attribute vec2 corner; varying vec2 uv; void main() { uv = corner; gl_Position = vec4(corner.x * 2. - 1., 1. - corner.y * 2., 0., 1.); }'
const FS = `
precision highp float;
varying vec2 uv;
uniform vec2 size, pins[${PINS}]; uniform float top, now, count, over; uniform vec3 hand;
float rand(float n) { return fract(sin(n * 91.345) * 47453.545); }
void main() {
  vec2 p = uv * size + vec2(0., top), next = pins[${PINS - 1}];
  vec3 c = vec3(0.);
  if (over > .5) {
    vec2 lamp = vec2(size.x * (.5 + .34 * sin(now * .37 + next.x)), next.y + 80. + sin(now * .53 + 1.) * 130.);
    lamp = mix(lamp, hand.xy, hand.z);                      // held by the finger, then it swings back
    float d = length((p - lamp) * vec2(1., 1.15)), swing = .94 + .06 * sin(now * 5.1) * sin(now * 1.7);
    c = vec3(1., .74, .42) * (.4 * exp(-d * d / 21000.) + .1 * exp(-d * d / 90000.)) * swing;
    for (int i = 0; i < 9; i++) {                             // dust in the lamplight
      float n = float(i) + 1.;
      vec2 mote = lamp + vec2(sin(now * .3 * rand(n) + n * 2.3) * 150., cos(now * .23 + n * 1.9) * 130. * rand(n * 3.));
      float e = length(p - mote);
      c += vec3(1., .85, .6) * .5 * exp(-e * e / 2.2) * exp(-d * d / 26000.);
    }
  } else {
    float run = count - 1. - 5. * (1. - fract(now * .24) * 1.25);          // from five clues back to the next one
    for (int i = 0; i < ${PINS - 1}; i++) {
      float at = float(i) - (${PINS}. - count);
      if (at < 0.) continue;
      vec2 a = pins[i], b = pins[i + 1] - a;
      float k = clamp(dot(p - a, b) / max(dot(b, b), 1.), 0., 1.), d = length(p - a - b * k), far = run - at - k;
      float pulse = far > 0. ? exp(-far * 2.6) : exp(-far * far * 60.);
      c += vec3(1., .5, .36) * (exp(-d * d / 5.) + .5 / (1. + d * d / 30.) * exp(-d / 16.)) * (.22 + 1.5 * pulse);
    }
    float d = length(p - next), beat = .5 + .5 * sin(now * 2.2);
    c += vec3(1., .72, .35) * exp(-d / (16. + 8. * beat)) * (.45 + .4 * beat);
  }
  gl_FragColor = vec4(c, 1.);
}`

export function lightBoard(board) {
  const sheet = document.createElement('canvas')
  const gl = sheet.getContext('webgl', { alpha: false, antialias: false, depth: false })
  if (!gl) return () => {}
  const program = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s)
  }
  gl.bindAttribLocation(program, 0, 'corner'); gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(program)); return () => {} }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const at = name => gl.getUniformLocation(program, name)
  const size = at('size'), top = at('top'), clock = at('now'), count = at('count'), over = at('over'), pinsAt = at('pins'), handAt = at('hand')
  const finger = [0, 0, 0], hold = { x: 0, y: 0, power: 0 }  // where the lamp is held, and where the finger is

  const layers = ['', 'is-over'].map(name => {
    const canvas = document.createElement('canvas')
    canvas.className = `cs-lamp ${name}`; canvas.setAttribute('aria-hidden', 'true')
    return { canvas, to: canvas.getContext('2d') }
  })
  board.prepend(layers[0].canvas); board.append(layers[1].canvas)
  let w = 0, h = 0, pw = 0, ph = 0, tall = 0, raf = 0, last = 0, t = 0, left = RUNS, frames = 0, spent = 0, seen = true, over_ = false

  function measure() {
    const o = board.getBoundingClientRect()
    w = board.clientWidth; tall = board.clientHeight; h = Math.min(tall, window.innerHeight + 200)
    pw = Math.ceil(w * FINE); ph = Math.ceil(h * FINE)
    sheet.width = pw; sheet.height = ph * 2
    for (const { canvas } of layers) { canvas.width = pw; canvas.height = ph; canvas.style.width = `${w}px`; canvas.style.height = `${h}px` }
    // the pins on the string, the last (the next clue) always at the end of the list
    const pins = [...board.querySelectorAll('[data-string]')].slice(-PINS).map(el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2 - o.left, r.top + r.height / 2 - o.top] })
    if (!pins.length) pins.push([w / 2, 0])
    const n = pins.length
    while (pins.length < PINS) pins.unshift(pins[0])
    gl.uniform2fv(pinsAt, new Float32Array(pins.flat())); gl.uniform1f(count, n); gl.uniform2f(size, w, h)
  }
  function draw() {
    const from = Math.round(Math.max(0, Math.min(tall - h, -board.getBoundingClientRect().top - 100)))
    gl.uniform1f(top, from); gl.uniform1f(clock, t)
    layers.forEach(({ canvas }, i) => {
      gl.viewport(0, i ? 0 : ph, pw, ph); gl.uniform1f(over, i)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      canvas.style.top = `${from}px`
    })
    layers.forEach(({ to }, i) => to.drawImage(sheet, 0, i * ph, pw, ph, 0, 0, pw, ph))
  }
  const stop = () => { cancelAnimationFrame(raf); raf = 0 }
  const start = () => { if (!raf && !over_ && seen && left > 0 && !document.hidden) { last = 0; raf = requestAnimationFrame(tick) } }
  function tick(now) {
    raf = requestAnimationFrame(tick)
    const ms = last ? now - last : FRAME
    if (ms < FRAME - 4) return
    last = now
    if (++frames > 6 && frames <= 46) { spent += ms; if (frames === 46 && spent / 40 > SLOW_FRAME) { strike(); end(); return } }
    const s = Math.min(ms, 100) / 1000
    left -= s
    t += s * Math.min(1, Math.max(0, left / 2))
    hold.power = Math.max(0, hold.power - s * .5)
    const k = 1 - Math.exp(-s * 7), pull = Math.min(1, hold.power * 1.6)
    finger[0] += (hold.x - finger[0]) * k; finger[1] += (hold.y - finger[1]) * k; finger[2] += (pull * .92 - finger[2]) * k
    gl.uniform3fv(handAt, finger)
    draw()
    if (left <= 0) stop()
  }
  const wake = () => { left = RUNS; start() }
  const offFinger = onFinger((x, y) => {
    const r = board.getBoundingClientRect()
    if (y < r.top || y > r.bottom) return
    hold.x = x - r.left; hold.y = y - r.top; hold.power = 1
    if (finger[2] < .05) { finger[0] = hold.x; finger[1] = hold.y }
    wake()
  })
  const visible = () => (document.hidden ? stop() : start())
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) start(); else stop() })
  const wide = new ResizeObserver(() => { if (board.clientWidth !== w || board.clientHeight !== tall) { measure(); left = Math.max(left, 3); start() } })
  function end() {
    if (over_) return
    over_ = true; stop()
    layers.forEach(x => x.canvas.remove())
    offFinger(); eye.disconnect(); wide.disconnect()
    document.removeEventListener('visibilitychange', visible)
    window.removeEventListener('pointerdown', wake); window.removeEventListener('scroll', wake)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  sheet.addEventListener('webglcontextlost', end)
  measure()
  eye.observe(board); wide.observe(board)
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('pointerdown', wake, { passive: true }); window.addEventListener('scroll', wake, { passive: true })
  return end
}
