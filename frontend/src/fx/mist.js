// Text that is still ahead in the grammar course, as ink that drifts in water with a soft light passing behind it,
// never clear enough to read: the faint parts of the letter (grammar/Letter.jsx, instead of a still blur) and the page
// that waits on the novel's blank sheet (Novel.jsx). Text that has just opened settles out of such ink: the letter's
// next part, a new clue (Case.jsx), a new page. Loaded only on phones that pass canFireworks(); the others keep the CSS blur.
//
// The real letters are drawn once into a texture (from where the browser put them), the shader does the rest. All the
// parts on screen are drawn in one WebGL canvas, one under the other, and each is then copied into its own small
// canvas, so they scroll with the page.
import { onFinger } from './hand'
import { strike } from './capable'

const ROOM = 10                // px around the text for the blur
const RUNS = 25                // seconds until it rests; a touch or a scroll starts it again
const FRAME = 1000 / 31
const SLOW_FRAME = 60
const SETTLE = 1.7             // seconds the text of an opened lesson takes to clear up

const VS = 'attribute vec2 corner; varying vec2 uv; void main() { uv = corner; gl_Position = vec4(corner.x * 2. - 1., 1. - corner.y * 2., 0., 1.); }'
const FS = `
precision highp float;
varying vec2 uv;
uniform sampler2D text; uniform vec2 size; uniform float now, seed, settle, line, upright; uniform vec3 ink, light, warm, hand;     // hand: the finger in this text, and how lately
float rand(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
float noise(vec2 p) {
  vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(rand(i), rand(i + vec2(1., 0.)), f.x), mix(rand(i + vec2(0., 1.)), rand(i + vec2(1., 1.)), f.x), f.y);
}
void main() {
  vec2 p = uv * size;
  // its place in the reading: line after line, or column after column from the right
  float row = floor(max(0., mix(p.y, size.x - p.x, upright) - ${ROOM}.) / line), rows = max(1., floor(mix(size.y, size.x, upright) / line));
  // 0: still ink in water, 1: settled; it settles in reading order
  float still = settle < 0. ? 0. : smoothstep(0., .4, settle * 1.4 - (row + mix(uv.x, uv.y, upright)) / rows);
  vec2 q = vec2(p.x + seed * 97., p.y) / 42.;
  vec2 drift = vec2(noise(q + vec2(now * .22, 0.)), noise(q * 1.3 + vec2(9., now * .3))) - .5;
  float pass = uv.x - fract(now * .11 + seed * .37) * 1.8 + .4;       // the light behind the paper
  vec2 away = p - hand.xy;
  float near = hand.z * exp(-dot(away, away) / 2200.) * (1. - still);
  float lit = min(1.2, exp(-pass * pass * 22.) + near);
  float soft = mix(3.4 + 3.2 * noise(q * 1.7 - now * .25) - .7 * lit, .0, still);
  vec2 at = p + drift * vec2(13., 9.) * (1. - still) - away / (length(away) + 1.) * near * 15.;      // the ink makes way for the finger
  float sum = 0., all = 0.;
  for (int i = 0; i < 20; i++) {
    float n = float(i), r = sqrt((n + .5) / 20.), a = n * 2.39996, w = exp(-r * r * 1.4);
    sum += w * texture2D(text, (at + vec2(cos(a), sin(a)) * r * soft * 1.55) / size).a; all += w;
  }
  float body = sum / all;
  float wisp = noise(q * vec2(1., 2.2) + vec2(now * .3, seed)) * noise(q * 2.3 - vec2(now * .17, 0.));
  vec2 rim = smoothstep(vec2(0.), vec2(16., 9.), min(p, size - p));
  float mist = wisp * .16 * (.35 + lit) * rim.x * rim.y * (1. - still);
  float solid = body * mix(.62 + .5 * lit, 1., still) + mist;
  vec3 color = mix(ink, light, (1. - still) * clamp(.22 + .75 * lit, 0., 1.));
  color = mix(color, warm, still * (1. - still) * 3.);
  gl_FragColor = vec4(color, 1.) * min(1., solid);
}`

const rgb = css => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = css; return [1, 3, 5].map(i => parseInt(c.fillStyle.slice(i, i + 2), 16) / 255) }

// Draw the letters of `p` where the browser put them. In a column a comma sits in the upper right corner of its square, and
// dashes and brackets are turned.
const CORNER = /[、。]/, TURNED = /[ー…―「」『』（）〜]/
function letters(p, box, dpr, upright) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(box.width * dpr); canvas.height = Math.round(box.height * dpr)
  const c = canvas.getContext('2d')
  c.scale(dpr, dpr); c.fillStyle = '#fff'
  const walk = document.createTreeWalker(p, NodeFilter.SHOW_TEXT), range = document.createRange()
  for (let node; (node = walk.nextNode());) {
    const el = node.parentElement
    if (el.closest('.lt-gap')) continue                      // a missing word stays missing
    const style = getComputedStyle(el)
    c.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const up = c.measureText('あ').fontBoundingBoxAscent
    let from = 0
    for (const char of node.data) {
      range.setStart(node, from); range.setEnd(node, from += char.length)
      const r = range.getClientRects()[0]
      if (!r || r.top >= box.bottom) continue
      if (!upright) { c.fillText(char, r.left - box.left, r.top - box.top + up); continue }
      const em = parseFloat(style.fontSize), off = CORNER.test(char) ? em * .6 : 0
      c.save()
      c.translate(r.left + r.width / 2 - box.left + off, r.top + r.height / 2 - box.top - off)
      if (TURNED.test(char)) c.rotate(Math.PI / 2)
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(char, 0, 0)
      c.restore()
    }
  }
  return canvas
}

// root: what holds the texts; texts: [{ host, settles }], each host with its text in a <p> of its own; settles: it has just
// opened. Returns how to take it all away.
export function mist(root, texts) {
  const sheet = document.createElement('canvas')
  const gl = sheet.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true })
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
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const uniform = {}
  for (const name of ['size', 'now', 'seed', 'settle', 'line', 'upright', 'ink', 'light', 'warm', 'hand']) uniform[name] = gl.getUniformLocation(program, name)

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const parts = new Map()                                   // the part's element → { canvas, … }
  let raf = 0, last = 0, t = Math.random() * 40, left = RUNS, frames = 0, spent = 0, over = false, width = root.clientWidth

  const finger = { x: 0, y: 0, power: 0 }                    // on the screen
  function paint() {                                         // the theme's colours
    const css = getComputedStyle(document.documentElement), get = name => rgb(css.getPropertyValue(name).trim())
    gl.uniform3fv(uniform.light, get('--accent')); gl.uniform3fv(uniform.warm, get('--sun'))
  }
  function prepare(el, part) {
    delete el.dataset.mist                                   // to see the text's own colour
    const p = el.querySelector(':scope > p'), style = getComputedStyle(p), r = p.getBoundingClientRect(), home = el.getBoundingClientRect()
    const box = { left: r.left - ROOM, top: r.top - ROOM, bottom: r.bottom, width: r.width + ROOM * 2, height: r.height + ROOM * 2 }
    if (!part.canvas) {
      part.canvas = document.createElement('canvas')
      part.canvas.className = 'lt-mist'; part.canvas.setAttribute('aria-hidden', 'true')
      part.to = part.canvas.getContext('2d')
      part.texture = gl.createTexture()
      el.append(part.canvas)
    }
    part.w = box.width; part.h = box.height; part.line = parseFloat(style.lineHeight)
    part.ink = rgb(style.color); part.upright = style.writingMode.startsWith('vertical')
    part.scale = part.opened ? dpr : 1                         // drifting ink has no sharp edge to lose
    part.canvas.width = Math.round(part.w * part.scale); part.canvas.height = Math.round(part.h * part.scale)
    Object.assign(part.canvas.style, { left: `${box.left - home.left - el.clientLeft}px`, top: `${box.top - home.top - el.clientTop}px`, width: `${part.w}px`, height: `${part.h}px` })
    gl.bindTexture(gl.TEXTURE_2D, part.texture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters(p, box, dpr, part.upright))
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    part.ready = true
  }
  function drop(el) {
    const part = parts.get(el)
    if (!part) return
    parts.delete(el); eye.unobserve(el)
    part.canvas?.remove(); if (part.texture) gl.deleteTexture(part.texture)
    delete el.dataset.mist
  }
  function draw() {
    const shown = [...parts].filter(([, x]) => x.seen)
    for (const [el, x] of shown) if (!x.ready) prepare(el, x)
    const w = Math.max(1, ...shown.map(([, x]) => x.canvas.width)), h = shown.reduce((s, [, x]) => s + x.canvas.height, 0)
    if (sheet.width < w || sheet.height < h) { sheet.width = Math.max(sheet.width, w); sheet.height = Math.max(sheet.height, h) }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    let y = 0
    for (const [, x] of shown) {
      gl.viewport(0, sheet.height - y - x.canvas.height, x.canvas.width, x.canvas.height)
      gl.bindTexture(gl.TEXTURE_2D, x.texture)
      gl.uniform2f(uniform.size, x.w, x.h); gl.uniform1f(uniform.now, t); gl.uniform1f(uniform.seed, x.no); gl.uniform1f(uniform.line, x.line)
      gl.uniform1f(uniform.upright, x.upright ? 1 : 0); gl.uniform3fv(uniform.ink, x.ink)
      const r = finger.power > .01 && x.canvas.getBoundingClientRect()
      gl.uniform3f(uniform.hand, r ? finger.x - r.left : 0, r ? finger.y - r.top : 0, r ? finger.power : 0)
      gl.uniform1f(uniform.settle, x.opened ? Math.min(1, x.age / SETTLE) : -1)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      x.y = y; y += x.canvas.height
    }
    for (const [el, x] of shown) {
      x.to.clearRect(0, 0, x.canvas.width, x.canvas.height)
      x.to.drawImage(sheet, 0, x.y, x.canvas.width, x.canvas.height, 0, 0, x.canvas.width, x.canvas.height)
      el.dataset.mist = ''                                   // from now on the text under it is hidden
      if (x.opened && x.age >= SETTLE) drop(el)
    }
  }
  const stop = () => { cancelAnimationFrame(raf); raf = 0 }
  function start() {
    if (raf || over || document.hidden || left <= 0 || ![...parts.values()].some(x => x.seen)) return
    last = 0; raf = requestAnimationFrame(tick)
  }
  function tick(now) {
    raf = requestAnimationFrame(tick)
    const ms = last ? now - last : FRAME
    if (ms < FRAME - 4) return
    last = now
    if (++frames > 6 && frames <= 46) {
      spent += ms
      if (frames === 46 && spent / 40 > SLOW_FRAME) { strike(); end(); return }          // the CSS blur comes back
    }
    const s = Math.min(ms, 100) / 1000
    left -= s
    t += s * Math.min(1, Math.max(0, left / 2))
    for (const x of parts.values()) if (x.opened && x.ready) x.age += s
    finger.power *= Math.exp(-s * 1.8)
    draw()
    if (left <= 0 || ![...parts.values()].some(x => x.seen)) stop()
  }
  const wake = () => { left = Math.max(left, RUNS); start() }
  const offFinger = onFinger((x, y) => { finger.x = x; finger.y = y; finger.power = 1; wake() })
  const visible = () => (document.hidden ? stop() : start())
  const again = () => { for (const x of parts.values()) x.ready = false; left = Math.max(left, 3); start() }     // measured anew at the next frame
  const eye = new IntersectionObserver(list => { for (const e of list) { const x = parts.get(e.target); if (x) x.seen = e.isIntersecting } start() }, { rootMargin: '60px' })
  const wide = new ResizeObserver(() => { if (root.clientWidth !== width) { width = root.clientWidth; again() } })
  const theme = new MutationObserver(() => { paint(); again() })
  function end() {
    if (over) return
    over = true; stop()
    for (const el of [...parts.keys()]) drop(el)
    offFinger(); eye.disconnect(); wide.disconnect(); theme.disconnect()
    document.removeEventListener('visibilitychange', visible)
    document.fonts?.removeEventListener?.('loadingdone', again)
    window.removeEventListener('pointerdown', wake); window.removeEventListener('scroll', wake)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  sheet.addEventListener('webglcontextlost', end)

  paint()
  texts.forEach(({ host, settles }, no) => { parts.set(host, { no, opened: settles, age: 0 }); eye.observe(host) })
  wide.observe(root)
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  document.addEventListener('visibilitychange', visible)
  document.fonts?.addEventListener?.('loadingdone', again)      // the Japanese font can arrive after the text
  window.addEventListener('pointerdown', wake, { passive: true }); window.addEventListener('scroll', wake, { passive: true })
  return end
}
