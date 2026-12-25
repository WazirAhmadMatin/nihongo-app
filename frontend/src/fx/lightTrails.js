// A win drawn with light: small lights climb a spiral with glowing tails, then six of them write 合
// (合格, "passed") in its real stroke order and two more close the ring of an exam stamp around it.
// With the strokes of a kanji (KanjiVG) they write that one instead: a kanji the learner has just got right.
// Plain WebGL, no library. The whole show is one fixed mesh in which every point knows when its light
// passes; the shader only compares that with the clock, so a frame costs two small draws.
// Loaded only on phones that pass canFireworks().

export const LENGTH = 5.2      // seconds
const SLOW_FRAME = 34          // ms; an average above this over the first frames ends the show
const TAIL = 0.42              // seconds a climbing light's tail takes to fade
const STAYS = 1e3              // the tail of a written stroke: it glows until the end
const WIDE = 20, SLIM = 9      // px of glow on each side of a stroke, and of a tail (more would fold over itself in the turns)
const SETTLED = 1.1          // until then no light has left the spiral, so the sign can still move (LEAP before the first stroke)
const FADE = 4.3               // when the sign starts to dissolve

// 合 on a 100 × 100 grid: [light that writes it, starts at, takes, points]
const SIGN = [
  [0, 1.55, .34, [[50, 6], [38, 24], [23, 38], [5, 48]]],
  [1, 1.80, .34, [[50, 6], [61, 23], [77, 38], [95, 48]]],
  [2, 2.08, .20, [[32, 45], [68, 45]]],
  [3, 2.26, .22, [[27, 61], [27, 96]]],
  [4, 2.44, .22, [[27, 61], [73, 61]]],
  [4, 2.66, .20, [[73, 61], [73, 96]]],
  [5, 2.84, .22, [[27, 91], [73, 91]]],
]
const WRITING = [1.55, 1.6]    // the strokes of another kanji: the first starts at, all of them take
const RING = [2.75, .75]       // starts at, takes

// The strokes of a kanji (svg paths in a box of 109) as [light, starts at, takes, points]
function strokesOf(paths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'path'), n = paths.length
  const gap = n > 1 ? WRITING[1] / (n - .2) : 0, takes = Math.min(.36, Math.max(.2, gap * 1.3))
  return paths.map((d, i) => {
    svg.setAttribute('d', d)
    const len = svg.getTotalLength()
    return [i % 6, WRITING[0] + i * gap, takes, Array.from({ length: 13 }, (_, j) => { const q = svg.getPointAtLength(len * j / 12); return [q.x / 1.09, q.y / 1.09] })]
  })
}

const COLORS = {
  dark: [[.12, .83, .72], [1, .78, .25], [1, .36, .33]],            // teal, yellow, coral, as light
  light: [[.02, .62, .55], [.93, .60, 0], [.93, .27, .29]],         // the same, deep enough to show on paper
}

const LIGHTS = `
uniform vec3 teal, sun, coral; uniform float now, paper, power, dense;     // power: from the streak; dense: many strokes, so thinner ones
vec3 hue(float height) {
  float at = abs(fract(height * .5 + now * .1) * 2. - 1.) * 2.;
  return at < 1. ? mix(teal, sun, smoothstep(.25, .8, at)) : mix(sun, coral, smoothstep(1.1, 1.8, at));
}
// On a dark page light is added; on a white one it can't show, so it is painted like ink.
vec4 shine(vec3 color, float core, float glow) {
  float ink = min(1., core * .95 + glow * .5);
  return mix(vec4(color * (core + glow) + core * .55, 1.), vec4(color * ink, ink), paper);
}`

const TRAIL_VS = `
attribute vec2 at, side; attribute vec4 when;     // side: px across and px past the end; when: passes, speed, tail, strength
uniform vec2 page;
varying vec2 off; varying vec4 life; varying float height;
void main() {
  off = side; life = when; height = at.y / page.y;
  gl_Position = vec4(at.x / page.x * 2. - 1., 1. - at.y / page.y * 2., 0., 1.);
}`
const TRAIL_FS = `
precision highp float;
varying vec2 off; varying vec4 life; varying float height;
uniform float fade;
${LIGHTS}
void main() {
  float tail = step(life.z, 10.), wide = mix(${WIDE.toFixed(1)}, ${SLIM.toFixed(1)}, tail);
  float age = now - life.x;
  float ahead = max(off.y, -age * life.y);        // px in front of the light: a round tip, not a cut
  float d = length(vec2(off.x, max(ahead, 0.)));
  if (d > wide) discard;
  age = max(age, 0.);
  float left = exp(-age / life.z) * life.w;
  float fresh = exp(-age * 5.);                   // white-hot where the light has just been
  float edge = 1. - d / wide;
  float thin = mix(2.3 - dense, 1.05, tail);     // a written stroke is bolder than a tail
  vec3 color = mix(mix(sun, coral, smoothstep(.1, .9, age)), hue(height), tail);   // and cools to stamp red
  float core = exp(-d * d / (thin * thin * (1. + fresh))) * left * (1. - fade);
  float glow = (.42 + .5 * fresh) * edge * edge / (1. + d * d / (18. - 12. * dense * (1. - tail) + 160. * fade)) * mix(1. - .45 * dense, power, tail) * left * (1. - fade * fade);
  gl_FragColor = shine(color, core, glow);
}`
const HEAD_VS = `
attribute vec3 light;                             // x, y, strength
uniform vec2 page; uniform float dpr, size;
varying float strong, height;
void main() {
  strong = light.z; height = light.y / page.y;
  gl_Position = vec4(light.x / page.x * 2. - 1., 1. - light.y / page.y * 2., 0., 1.);
  gl_PointSize = size * dpr;
}`
const HEAD_FS = `
precision highp float;
varying float strong, height; uniform float size;
${LIGHTS}
void main() {
  float d = length(gl_PointCoord - .5) * size, edge = max(0., 1. - d * 2. / size);
  gl_FragColor = shine(hue(height), exp(-d * d / 5.) * strong, .6 * power * edge * edge * edge / (1. + d * d / 60.) * strong);
}`

const mix = (a, b, k) => a + (b - a) * k
const ease = k => k * k * (3 - 2 * k)
const bezier = (a, b, c, d, k) => {
  const m = 1 - k
  return [0, 1].map(i => m * m * m * a[i] + 3 * m * m * k * b[i] + 3 * m * k * k * c[i] + k * k * k * d[i])
}

// Every path of the show, in px: { pts: [[x, y, second, strength]], tail }
// `sign` and `star`: the points to write 合 on and to climb to, `room` the height free for the sign
function choreograph(w, h, { sign: spot, star, room } = {}, strokes = SIGN, more = 0) {
  const size = Math.min(w * .54, h * .34, room ? room * .58 : Infinity), R = size * .8
  const cx = spot ? spot.x : w / 2, cy = Math.max(R + 8, Math.min(h - R - 8, spot ? spot.y : h * .36))
  const sign = ([x, y]) => [cx + (x - 50) / 100 * size, cy + (y - 52) / 100 * size]
  const foot = h * .93, top = Math.max(20, star ? star.y : cy - size), wide = Math.min(w * .46, 260)
  const paths = [], heads = []

  // Up the cone: wide and slow at the foot, narrow at the top, dimmer on its far side
  const climb = (i, takes = 1.9 + (i * 7 % 5) * .1) => {
    const from = (i % 7) * .11 + i * .012, turn = i * 2.399, way = i % 3 ? 1 : -1
    return t => {
      const k = Math.max(0, (t - from) / takes), up = k * (1.25 - .25 * k)
      const angle = turn + way * k * 11, r = wide * (1 - up * .97)
      const near = .5 + .5 * Math.sin(angle)
      return [cx + r * Math.cos(angle), mix(foot, top, up) + r * .23 * Math.sin(angle), t,
        (.35 + .65 * near) * Math.min(1, k * 7) * Math.min(1, Math.max(0, (1 - k) * 6))]
    }
  }
  const sampled = (f, from, to, step = 1 / 90) => {
    const n = Math.max(2, Math.ceil((to - from) / step))
    return Array.from({ length: n + 1 }, (_, j) => f(mix(from, to, j / n)))
  }
  const along = (pts, k) => {
    const at = k * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(at)), a = pts[i], b = pts[i + 1]
    return [mix(a[0], b[0], at - i), mix(a[1], b[1], at - i)]
  }
  const LEAP = .42             // seconds from the spiral to the first point of a stroke

  // the lights that write
  const pens = {}
  for (const [pen, from, takes, grid] of strokes) {
    const pts = grid.map(sign)
    const stroke = t => {
      const k = ease((t - from) / takes)
      const [x, y] = pts.length === 4 ? bezier(...pts, k) : along(pts, k)
      return [x, y, t, 1]
    }
    const written = sampled(stroke, from, from + takes, 1 / 120)
    paths.push({ pts: written, tail: STAYS })
    if (pens[pen]) { pens[pen].push(...written); continue }
    pens[pen] = [...approach(pen * 2 + 1, from, pts[0], pts[1]), ...written]
  }
  // and the two that close the ring, from its foot to its top
  for (const way of [-1, 1]) {
    const [from, takes] = RING
    const ring = t => {
      const a = Math.PI / 2 + way * Math.PI * ease((t - from) / takes)
      return [cx + R * Math.cos(a), cy + R * Math.sin(a), t, .8]
    }
    const drawn = sampled(ring, from, from + takes, 1 / 120)
    paths.push({ pts: drawn, tail: STAYS })
    heads.push([...approach(way > 0 ? 13 : 16, from, ring(from), [cx - way * R, cy + R]), ...drawn])
  }
  heads.push(...Object.values(pens))

  // leaves the spiral in the direction it was flying and arrives in the direction of the stroke
  function approach(i, at, first, next) {
    const off = at - LEAP, fly = climb(i, off * 1.5), a = fly(off), b = fly(off + .01)
    const speed = LEAP / 3 / .01
    const p1 = [a[0] + (b[0] - a[0]) * speed, a[1] + (b[1] - a[1]) * speed]
    const p2 = [first[0] - (next[0] - first[0]) * .5, first[1] - (next[1] - first[1]) * .5]
    const way = [...sampled(fly, 0, off).filter(p => p[3] > 0),
      ...sampled(t => { const k = (t - off) / LEAP; return [...bezier(a, p1, p2, first, k), t, mix(Math.max(a[3], .3), 1, k)] }, off, at).slice(1)]
    paths.push({ pts: way, tail: TAIL })
    return way
  }

  // the rest only climb
  for (let i = 0; i < 22 + more; i++) {
    if ([1, 3, 5, 7, 9, 11, 13, 16].includes(i)) continue
    const way = sampled(climb(i), 0, 3).filter(p => p[3] > 0)
    paths.push({ pts: way, tail: TAIL })
    heads.push(way)
  }
  return { paths, heads }
}

// One strip of triangles through all the paths
function mesh(paths) {
  const out = []
  for (const { pts, tail } of paths) {
    const glow = tail === STAYS ? WIDE : SLIM
    const n = pts.length
    const rows = pts.map((p, j) => {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n - 1, j + 1)]
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1
      return { x: p[0], y: p[1], ux: dx / len, uy: dy / len, past: 0, t: p[2], speed: Math.max(60, len / (b[2] - a[2])), strong: p[3] }
    })
    const end = (r, s) => ({ ...r, x: r.x + r.ux * glow * s, y: r.y + r.uy * glow * s, past: glow })
    rows.unshift(end(rows[0], -1)); rows.push(end(rows[rows.length - 1], 1))
    rows.forEach((r, j) => {
      const pair = [1, -1].map(s => [r.x - r.uy * glow * s, r.y + r.ux * glow * s, glow * s, r.past, r.t, r.speed, tail, r.strong])
      if (j === 0 && out.length) out.push(out[out.length - 1], pair[0])        // an empty hop to the next path
      out.push(...pair)
      if (j === rows.length - 1) out.push(pair[1])
    })
  }
  return new Float32Array(out.flat())
}

// Where a light is at second t (its path is in order of time)
function headAt(way, t) {
  const last = way[way.length - 1]
  if (t < way[0][2]) return null
  if (t >= last[2]) { const left = 1 - (t - last[2]) * 4; return left > 0 ? [last[0], last[1], last[3] * left] : null }
  let lo = 0, hi = way.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (way[m][2] <= t) lo = m; else hi = m }
  const a = way[lo], b = way[hi], k = (t - a[2]) / (b[2] - a[2] || 1)
  return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[3], b[3], k)]
}

export function createLights(canvas, { width, height, dpr = 1, dark = false, aim, strokes, power = 0 }) {
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr)
  const gl = canvas.getContext('webgl', { alpha: !dark, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' })
  if (!gl) throw new Error('no WebGL')
  const program = (vs, fs) => {
    const p = gl.createProgram()
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type)
      gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader')
    gl.useProgram(p)
    const at = name => gl.getUniformLocation(p, name)
    const [teal, sun, coral] = COLORS[dark ? 'dark' : 'light']
    gl.uniform3fv(at('teal'), teal); gl.uniform3fv(at('sun'), sun); gl.uniform3fv(at('coral'), coral)
    gl.uniform2f(at('page'), width, height); gl.uniform1f(at('paper'), dark ? 0 : 1)
    gl.uniform1f(at('power'), 1 + power * .7); gl.uniform1f(at('dense'), Math.min(1, Math.max(0, ((strokes?.length || 6) - 6) / 8)))
    gl.uniform1f(at('dpr'), dpr); gl.uniform1f(at('size'), 64)
    return { p, now: at('now'), fade: at('fade') }
  }
  const trail = program(TRAIL_VS, TRAIL_FS), head = program(HEAD_VS, HEAD_FS)
  let heads, count, spots
  const lines = gl.createBuffer(), points = gl.createBuffer()
  const aimAt = spot => {
    const show = choreograph(width, height, spot, strokes && strokesOf(strokes), Math.round(power * 16)), strip = mesh(show.paths)
    heads = show.heads; count = strip.length / 8; spots = new Float32Array(heads.length * 3)
    gl.bindBuffer(gl.ARRAY_BUFFER, lines); gl.bufferData(gl.ARRAY_BUFFER, strip, gl.STATIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER, points); gl.bufferData(gl.ARRAY_BUFFER, spots.byteLength, gl.DYNAMIC_DRAW)
  }
  aimAt(aim)
  const feed = (p, name, n, stride, from) => {
    const at = gl.getAttribLocation(p, name)
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, stride * 4, from * 4)
  }
  gl.viewport(0, 0, canvas.width, canvas.height)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, dark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA)
  gl.clearColor(0, 0, 0, dark ? 1 : 0)

  return {
    aimAt,
    draw(t) {
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(trail.p); gl.uniform1f(trail.now, t)
      gl.uniform1f(trail.fade, ease(Math.min(1, Math.max(0, (t - FADE) / (LENGTH - FADE)))))
      gl.bindBuffer(gl.ARRAY_BUFFER, lines)
      feed(trail.p, 'at', 2, 8, 0); feed(trail.p, 'side', 2, 8, 2); feed(trail.p, 'when', 4, 8, 4)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, count)
      let n = 0
      for (const way of heads) { const p = headAt(way, t); if (p) { spots.set(p, n * 3); n++ } }
      if (!n) return
      gl.useProgram(head.p); gl.uniform1f(head.now, t)
      gl.bindBuffer(gl.ARRAY_BUFFER, points); gl.bufferSubData(gl.ARRAY_BUFFER, 0, spots)
      feed(head.p, 'light', 3, 3, 0)
      gl.drawArrays(gl.POINTS, 0, n)
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext() },
  }
}

// The same promise as playFireworks: resolves to a function that ends the show
export async function playLights(host, { dark = false, aim, strokes, power, onEnd, onSlow } = {}) {
  const canvas = document.createElement('canvas')
  let spot = aim?.()
  const lights = createLights(canvas, {
    width: host.clientWidth, height: host.clientHeight, dpr: Math.min(window.devicePixelRatio || 1, 1.5), dark, aim: spot, strokes, power,
  })
  let raf = 0, over = false
  function stop() {
    if (over) return
    over = true
    cancelAnimationFrame(raf)
    canvas.remove()
    lights.dispose()
    onEnd?.()
  }
  lights.draw(0)
  host.append(canvas)

  let last = 0, frames = 0, spent = 0, t = 0
  const tick = at => {
    const ms = last ? at - last : 16
    last = at
    if (document.hidden) { stop(); return }
    if (++frames > 6 && frames <= 36) {
      spent += ms
      if (frames === 36 && spent / 30 > SLOW_FRAME) { onSlow?.(); stop(); return }
    }
    t += Math.min(ms, 50) / 1000
    if (t >= LENGTH) { stop(); return }
    if (aim && t < SETTLED && frames % 6 === 0) {        // the weekly rank can still arrive and push the picture down
      const now = aim()
      if (now.sign && Math.abs(now.sign.y - (spot.sign?.y ?? 0)) > 2) { spot = { ...now, star: spot.star }; lights.aimAt(spot) }
    }
    lights.draw(t)
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return stop
}
