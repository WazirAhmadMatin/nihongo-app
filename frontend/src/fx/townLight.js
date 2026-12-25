// Living light in the town on Today, between the drawing and the word signs. Night: the lanterns, the shop
// sign and the moon breathe and shine back from a wet road. Morning: sunbeams and dust in them. Both follow the real
// season and hour (season.js): snow, petals, rain, fireflies, leaves, a low sun. What falls makes way for the finger,
// and the lantern swings when the phone leans.
// One shader over the picture, 30 frames a second; it comes to rest after a while and when it can't be seen.
import { onFinger, onTilt } from './hand'
import { strike } from './capable'

const RUNS = 25                // seconds until it rests; a touch on the page starts it again
const FRAME = 1000 / 31
const SLOW_FRAME = 60

const VS = 'attribute vec2 corner; void main() { gl_Position = vec4(corner * 2. - 1., 0., 1.); }'
const HEAD = `
precision highp float;
uniform vec2 page; uniform float now, dpr, zoom, warm, sway; uniform vec3 hand;    // hand: where the finger is, and how lately
float rand(float n) { return fract(sin(n * 91.345) * 47453.545); }
float rand2(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
vec2 place() {                                    // where we are in the drawing (400 × 300, cut like the svg)
  vec2 at = vec2(gl_FragCoord.x, page.y * dpr - gl_FragCoord.y) / dpr;
  return (at - page * .5) / zoom + vec2(200., 150.);
}
vec2 pushed(vec2 p) {                             // what falls makes way for the finger
  vec2 v = p - hand.xy; float d = length(v) + .01;
  return p - v / d * 26. * hand.z * exp(-d * d / 2600.);
}`

// What falls through the scene: vec4(colour, how solid). Three sheets of it, the near one large and quick.
const sheets = (size, body) => `
vec4 fall(vec2 p) {
  p = pushed(p); vec3 color = vec3(0.); float solid = 0.;
  for (int i = 0; i < 3; i++) {
    float far = float(i), cell = ${size} * (1. - far * .24);
    vec2 q = p;
    ${body}
  }
  return vec4(color, min(solid, 1.));
}`
// A petal or a leaf: an ellipse that turns and shows its edge as it falls
const TURNING = (size, speed, long, colors) => sheets(size, `
    q += vec2(now * (9. - far * 2.) + sway * 30. + sin(now * .6 + p.y * .02 + far * 2.) * 9., -now * (${speed} - far * 4.));
    vec2 id = floor(q / cell); float r = rand2(id + far * 17.);
    if (r > .62) continue;
    vec2 v = (fract(q / cell) - .5 - (vec2(rand2(id + 3.), rand2(id + 7.)) - .5) * .56) * cell;
    float a = now * (.7 + r) + r * 40., flat_ = .35 + .65 * abs(sin(now * (1. + r) + r * 20.)), big = ${long} * (1. - far * .22);
    v = vec2(cos(a) * v.x + sin(a) * v.y, (cos(a) * v.y - sin(a) * v.x) / flat_);
    float on = smoothstep(1.15, .8, length(v / vec2(big, big * .6)));
    color = mix(color, ${colors} * (.82 + .18 * flat_), on); solid = max(solid, on * (.95 - far * .2));`)
const FALLS = {
  '': 'vec4 fall(vec2 p) { return vec4(0.); }',
  fireflies: 'vec4 fall(vec2 p) { return vec4(0.); }',
  snow: sheets('46.', `
    q += vec2(sin(now * .5 + p.y * .025 + far * 2.) * 7. + sway * 26. + now * 3., -now * (20. - far * 5.));
    vec2 id = floor(q / cell); float r = rand2(id + far * 17.);
    vec2 v = (fract(q / cell) - .5 - (vec2(rand2(id + 3.), rand2(id + 7.)) - .5) * .7) * cell;
    float d = length(v), big = (1.3 + 1.7 * r) * (1. - far * .22), on = smoothstep(big + .9, big - .6, d);
    color = mix(color, mix(vec3(1.), vec3(.72, .82, .92), smoothstep(big * .5, big + .6, d)), on); solid = max(solid, on * (.95 - far * .2));`),
  petals: TURNING('58.', '20.', '4.4', 'mix(vec3(1., .74, .82), vec3(.98, .6, .72), r * 1.6)'),
  leaves: TURNING('70.', '25.', '5.6', '(r < .22 ? vec3(.93, .36, .2) : r < .42 ? vec3(.98, .66, .16) : vec3(.8, .25, .2))'),
  // streaks, and rings where the drops meet the road
  rain: `
vec4 fall(vec2 p) {
  vec2 o = p; p = pushed(p); float solid = 0.;
  for (int i = 0; i < 3; i++) {
    float far = float(i), wide = 15. - far * 3.;
    vec2 q = vec2(p.x + p.y * (.09 + sway * .35), p.y - now * (330. - far * 60.));
    float col = floor(q.x / wide), r = rand(col + far * 31.);
    q.y += r * 700.;
    float cell = floor(q.y / 120.), y = fract(q.y / 120.);
    float x = (fract(q.x / wide) - .2 - .6 * rand(col + cell * 7.)) * wide;
    solid += step(.45, rand(cell + col * 3.)) * exp(-x * x * 3.) * smoothstep(.0, .22, y) * smoothstep(.25, .22, y) * (.55 - far * .13);
  }
  float road = smoothstep(185., 230., o.y);
  vec2 g = o / vec2(34., 15.), id = floor(g); float beat = now * 1.3 + rand2(id) * 9., k = fract(beat);
  vec2 v = (fract(g) - .5 - (vec2(rand2(id + floor(beat)), rand2(id + floor(beat) + 5.)) - .5) * .5) * vec2(34., 34.);
  float ring = length(v) - k * 11.;
  solid += road * exp(-ring * ring * 1.4) * (1. - k) * .55;
  return vec4(vec3(.68, .8, .92), min(solid, 1.));
}`,
}
const NIGHT = weather => `${HEAD}${FALLS[weather]}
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
  vec3 c = lamp(p, vec2(82. - sway * 16., 204.), vec3(1., .55, .25), 46., 0.);
  c += lamp(p, vec2(322., 136.), vec3(.15, .85, .75), 40., 2.);
  c += lamp(p, vec2(157., 184.), vec3(.55, .85, 1.), 20., 4.) * .8;
  c += lamp(p, vec2(278., 120.), vec3(1., .75, .3), 30., 5.) * .5;
  float moon = length(p - vec2(330., 40.));
  c += vec3(.75, .8, .95) * exp(-moon / 26.) * (.3 + .05 * sin(now * .7));
  for (int i = 0; i < ${weather === 'fireflies' ? 14 : 1}; i++) {
    ${weather === 'fireflies' ? '' : 'break;'}
    float n = float(i) + 1., slow = .16 + .12 * rand(n);
    vec2 fly = vec2(40. + 320. * rand(n * 3.1), 120. + 130. * rand(n * 5.7));
    fly += vec2(sin(now * slow * 2. + n * 2.4) * 34. + sin(now * slow * 5. + n) * 7., cos(now * slow * 2.7 + n * 1.7) * 20.);
    fly += (hand.xy - fly) * .55 * hand.z;         // and they come to see who is there
    float d = length(p - fly), pulse = smoothstep(-.2, 1., sin(now * (.9 + rand(n * 7.)) + n * 4.));
    c += vec3(.85, 1., .45) * pulse * (exp(-d * d / 1.6) + .35 * exp(-d * d / 42.));
  }
  // the last or the first light of the day, low over the street
  float low = (p.y - 128.) / 46.;
  c += mix(vec3(.75, .2, .3), vec3(1., .5, .2), smoothstep(90., 150., p.y)) * exp(-low * low) * step(p.y, 200.) * smoothstep(200., 150., p.y) * .42 * warm;
  float palm = length(p - hand.xy);
  c += vec3(1., .72, .4) * .22 * hand.z * exp(-palm * palm / 900.);
  vec4 f = fall(p);
  gl_FragColor = vec4(c + f.rgb * f.a * ${weather === 'rain' ? '.6' : '.8'}, 1.);
}`
const MORNING = weather => `${HEAD}${FALLS[weather]}
void main() {
  vec2 p = place(), sun = vec2(330., 40.), v = p - sun;
  float d = length(v), a = atan(v.y, -v.x);
  float rays = .5 + .5 * sin(a * 13. + now * .22) * sin(a * 7. - now * .16 + 1.3);
  rays = smoothstep(.42, .95, rays) * smoothstep(0., .35, a) * smoothstep(1.75, 1.2, a);
  float light = rays * ${weather === 'rain' || weather === 'snow' ? '.22' : '.5'} * exp(-d / 230.) * smoothstep(14., 60., d) + .55 * exp(-d * d / 900.) * (.85 + .15 * sin(now * .9));
  float dust = 0.;
  for (int i = 0; i < 12; i++) {
    float n = float(i) + 1.;
    vec2 mote = vec2(mod(400. * rand(n * 3.1) - now * (3. + 5. * rand(n)), 400.), 60. + 170. * rand(n * 5.7) + sin(now * .5 + n * 2.) * 12.);
    float e = length(p - mote);
    dust += (.35 + .65 * smoothstep(-.3, 1., sin(now * (.8 + rand(n * 7.)) + n * 4.))) * exp(-e * e / (1.5 + 2. * rand(n * 2.)));
  }
  float solid = min(.8, light + dust * .8);
  vec4 c = vec4(mix(mix(vec3(1., .9, .62), vec3(1., .7, .38), warm), vec3(1.), dust) * solid, solid);
  float glow = warm * .22 * smoothstep(260., 60., p.y);
  c = c + vec4(vec3(1., .56, .28) * glow, glow) * (1. - c.a);
  vec4 f = fall(p);
  gl_FragColor = vec4(f.rgb * f.a, f.a) + c * (1. - f.a);
}`

export function createTownLight(canvas, { width, height, dpr = 1, dark, weather = '', warm = 0 }) {
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
  if (!gl) throw new Error('no WebGL')
  const p = gl.createProgram()
  for (const [type, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, (dark ? NIGHT : MORNING)(weather)]]) {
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
  set('page', width, height); set('dpr', dpr); set('zoom', Math.max(width / 400, height / 300)); set('warm', warm)
  const now = gl.getUniformLocation(p, 'now'), hand = gl.getUniformLocation(p, 'hand'), sway = gl.getUniformLocation(p, 'sway')
  gl.viewport(0, 0, canvas.width, canvas.height)
  return {
    draw(t, finger = [0, 0, 0], swing = 0) { gl.uniform1f(now, t); gl.uniform3fv(hand, finger); gl.uniform1f(sway, swing); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}

// Puts the light into `host` (the box over the drawing); returns how to take it away
export function lightTown(host, scene = {}) {
  const lantern = host.parentElement?.querySelector('.lanterns')
  const finger = [200, 150, 0]                       // in the drawing's own measure; the last number fades
  let lean = 0, swing = 0, speed = 0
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
    finger[2] *= Math.exp(-s * 1.4)
    // the lantern on its string: pulled down, moved by the lean of the phone and a little wind
    speed += ((lean * .5 + Math.sin(t * .9) * .035 - swing) * 26 - speed * 1.5) * s
    swing += speed * s
    lantern?.setAttribute('transform', `rotate(${(swing * 57.3).toFixed(2)} 82 188)`)
    light.draw(t, finger, swing)
    if (left <= 0) stop()
  }
  function clear() { stop(); canvas?.remove(); light?.dispose(); light = canvas = null }
  function build() {
    clear()
    if (slow) return
    canvas = document.createElement('canvas')
    const dark = document.documentElement.dataset.theme === 'dark'
    try { light = createTownLight(canvas, { width: host.clientWidth, height: host.clientHeight, dark, ...scene }) } catch { canvas = null; return }
    light.draw(t)
    host.append(canvas)
    start()
  }
  const wake = () => { left = RUNS; start() }
  const visible = () => (document.hidden ? stop() : start())
  const watch = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) start(); else stop() })
  const theme = new MutationObserver(build)
  const offFinger = onFinger((x, y) => {
    const r = host.getBoundingClientRect()
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return
    const zoom = Math.max(r.width / 400, r.height / 300)
    finger[0] = (x - r.left - r.width / 2) / zoom + 200; finger[1] = (y - r.top - r.height / 2) / zoom + 150; finger[2] = 1
    if (Math.hypot(finger[0] - 82, finger[1] - 204) < 34) speed += finger[0] < 82 ? -1.2 : 1.2     // a touch sets it swinging
    wake()
  })
  const offTilt = onTilt(side => { if (Math.abs(side - lean) > .12) wake(); lean = side })
  build()
  watch.observe(host)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('pointerdown', wake, { passive: true })
  return () => {
    clear(); offFinger(); offTilt(); lantern?.removeAttribute('transform'); watch.disconnect(); theme.disconnect()
    document.removeEventListener('visibilitychange', visible)
    window.removeEventListener('pointerdown', wake)
  }
}
