// Living light in the town on Today, between the drawing and the word signs. Night: the lanterns, the shop
// sign and the moon breathe and shine back from a wet road, fireflies drift. Morning: sunbeams and dust in them.
// One shader over the picture, 30 frames a second; it comes to rest after a while and when it can't be seen.
import { strike } from './capable'

const RUNS = 25                // seconds until it rests; a touch on the page starts it again
const FRAME = 1000 / 31
const SLOW_FRAME = 60

const VS = 'attribute vec2 corner; void main() { gl_Position = vec4(corner * 2. - 1., 0., 1.); }'
const HEAD = `
precision highp float;
uniform vec2 page; uniform float now, dpr, zoom;
float rand(float n) { return fract(sin(n * 91.345) * 47453.545); }
vec2 place() {                                    // where we are in the drawing (400 × 300, cut like the svg)
  vec2 at = vec2(gl_FragCoord.x, page.y * dpr - gl_FragCoord.y) / dpr;
  return (at - page * .5) / zoom + vec2(200., 150.);
}`
const NIGHT = `${HEAD}
vec3 lamp(vec2 p, vec2 at, vec3 color, float size, float beat) {
  float d = length(p - at), flicker = .82 + .12 * sin(now * 2.1 + beat) + .06 * sin(now * 7.3 + beat * 3.);
  vec3 light = color * exp(-d * d / (size * size)) * .5 * flicker;
  // its reflection: a tall streak on the road, broken by ripples
  float wet = smoothstep(196., 236., p.y) * smoothstep(0., 24., p.y - 150. - abs(p.x - 200.) * .9);
  float wave = sin(p.y * .55 - now * 1.6 + beat) * 2.6 + sin(p.y * 1.3 + now * 2.3) * 1.3;
  float x = (p.x - mix(at.x, 200., .3) + wave) / (size * .42);
  return light + color * exp(-x * x) * wet * (.3 + .16 * sin(p.y * .9 - now * 2.4)) * flicker;
}
void main() {
  vec2 p = place();
  vec3 c = lamp(p, vec2(82., 204.), vec3(1., .55, .25), 46., 0.);
  c += lamp(p, vec2(322., 136.), vec3(.15, .85, .75), 40., 2.);
  c += lamp(p, vec2(157., 184.), vec3(.55, .85, 1.), 20., 4.) * .8;
  c += lamp(p, vec2(278., 120.), vec3(1., .75, .3), 30., 5.) * .5;
  float moon = length(p - vec2(330., 40.));
  c += vec3(.75, .8, .95) * exp(-moon / 26.) * (.3 + .05 * sin(now * .7));
  for (int i = 0; i < 12; i++) {
    float n = float(i) + 1., slow = .16 + .12 * rand(n);
    vec2 fly = vec2(40. + 320. * rand(n * 3.1), 120. + 130. * rand(n * 5.7));
    fly += vec2(sin(now * slow * 2. + n * 2.4) * 34. + sin(now * slow * 5. + n) * 7., cos(now * slow * 2.7 + n * 1.7) * 20.);
    float d = length(p - fly), pulse = smoothstep(-.2, 1., sin(now * (.9 + rand(n * 7.)) + n * 4.));
    c += vec3(.85, 1., .45) * pulse * (exp(-d * d / 1.6) + .35 * exp(-d * d / 42.));
  }
  gl_FragColor = vec4(c, 1.);
}`
const MORNING = `${HEAD}
void main() {
  vec2 p = place(), sun = vec2(330., 40.), v = p - sun;
  float d = length(v), a = atan(v.y, -v.x);
  float rays = .5 + .5 * sin(a * 13. + now * .22) * sin(a * 7. - now * .16 + 1.3);
  rays = smoothstep(.42, .95, rays) * smoothstep(0., .35, a) * smoothstep(1.75, 1.2, a);
  float light = rays * .5 * exp(-d / 230.) * smoothstep(14., 60., d) + .55 * exp(-d * d / 900.) * (.85 + .15 * sin(now * .9));
  float dust = 0.;
  for (int i = 0; i < 12; i++) {
    float n = float(i) + 1.;
    vec2 mote = vec2(mod(400. * rand(n * 3.1) - now * (3. + 5. * rand(n)), 400.), 60. + 170. * rand(n * 5.7) + sin(now * .5 + n * 2.) * 12.);
    float e = length(p - mote);
    dust += (.35 + .65 * smoothstep(-.3, 1., sin(now * (.8 + rand(n * 7.)) + n * 4.))) * exp(-e * e / (1.5 + 2. * rand(n * 2.)));
  }
  float solid = min(.8, light + dust * .8);
  gl_FragColor = vec4(mix(vec3(1., .9, .62), vec3(1.), dust) * solid, solid);
}`

export function createTownLight(canvas, { width, height, dpr = 1, dark }) {
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) throw new Error('no WebGL')
  const p = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, dark ? NIGHT : MORNING]]) {
    const s = gl.createShader(type)
    gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
  }
  gl.bindAttribLocation(p, 0, 'corner'); gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader')
  gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const set = (name, ...v) => gl[`uniform${v.length}f`](gl.getUniformLocation(p, name), ...v)
  set('page', width, height); set('dpr', dpr); set('zoom', Math.max(width / 400, height / 300))
  const now = gl.getUniformLocation(p, 'now')
  gl.viewport(0, 0, canvas.width, canvas.height)
  return {
    draw(t) { gl.uniform1f(now, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}

// Puts the light into `host` (the box over the drawing); returns how to take it away
export function lightTown(host) {
  let light, canvas, raf = 0, last = 0, t = 0, left = RUNS, seen = true, frames = 0, spent = 0, slow = false
  function stop() { cancelAnimationFrame(raf); raf = 0 }
  function start() { if (!raf && light && seen && !slow && !document.hidden && left > 0) { last = 0; raf = requestAnimationFrame(tick) } }
  function tick(now) {
    raf = requestAnimationFrame(tick)
    const ms = last ? now - last : FRAME
    if (ms < FRAME - 4) return
    last = now
    if (++frames > 4 && frames <= 44) {
      spent += ms
      if (frames === 44 && spent / 40 > SLOW_FRAME) { slow = true; strike(); clear(); return }
    }
    const s = Math.min(ms, 100) / 1000
    left -= s
    t += s * Math.min(1, Math.max(0, left / 2))        // slows down to a rest instead of stopping short
    light.draw(t)
    if (left <= 0) stop()
  }
  function clear() { stop(); canvas?.remove(); light?.dispose(); light = canvas = null }
  function build() {
    clear()
    if (slow) return
    canvas = document.createElement('canvas')
    const dark = document.documentElement.dataset.theme === 'dark'
    try { light = createTownLight(canvas, { width: host.clientWidth, height: host.clientHeight, dark }) } catch { canvas = null; return }
    light.draw(t)
    host.append(canvas)
    start()
  }
  const wake = () => { left = RUNS; start() }
  const visible = () => (document.hidden ? stop() : start())
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) start(); else stop() })
  const theme = new MutationObserver(build)
  build()
  watch.observe(host)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('pointerdown', wake, { passive: true })
  return () => {
    clear(); watch.disconnect(); theme.disconnect()
    document.removeEventListener('visibilitychange', visible)
    window.removeEventListener('pointerdown', wake)
  }
}
