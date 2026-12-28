// The shaders of a medal in 3D, for the coin (medal3d.js) and the cat's scene (celebrate3d.js): light behind it in the
// manner of its kind, foil on its face, glints on its metal, and a wave of light when it lands.
// Only on phones that pass canLights(). Everything here is laid over a medal that is complete without it: when the phone
// refuses a shader or draws too slowly, `off()` takes it away and the plain medal goes on.
import * as THREE from 'three'
import { canLights, pace } from './capable'
import { FOIL, NOISE, REFUSED, TOOLS, lookOf } from './medalGlsl'

const SLOW_FRAME = 50                  // ms
let rest = false                       // it was slow or refused once: plain medals until the app is opened again

const FLAT = 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'
// On a dark page light is light; on a white card it is painted, in the deeper colour
const PAINT = `
vec4 paint(vec3 color, float light) {
  float solid = clamp(mix(max(color.r, max(color.g, color.b)) * light, light * .8, paper), 0., 1.);
  return vec4(mix(min(color * light, 1.), color * solid, paper), solid);
}`

const AURA = `
precision highp float;
varying vec2 at;
uniform float now, hit, power, paper, rainbow, rays, swirl, petals, embers, stars; uniform vec3 tint, deep;
${TOOLS}${PAINT}
void main() {
  float r = length(at), a = atan(at.y, at.x), out_ = 1. - smoothstep(.45, .98, r);
  float warm = exp(-r * r * 4.5);
  // two fans of rays that turn against each other: where they meet it is bright
  float fan = (.5 + .5 * sin(a * 9. + now * .35)) * (.5 + .5 * sin(a * 14. - now * .27 + 1.7)) + .35 * (.5 + .5 * sin(a * 5. - now * .18));
  float light = warm * .5 + rays * fan * fan * .95 * exp(-r * 1.5);
  // two arms of a spiral
  float arm = .5 + .5 * sin(a * 2. - log(r + .05) * 5. - now * .7);
  light += swirl * arm * arm * (.35 + .3 * sin(a * 7. + r * 16. - now * .5) * sin(r * 11. + now * .3)) * exp(-r * 1.4) * 1.3;
  // five petals, one inside the other
  float open = .06 * sin(now * .9), leaf = abs(cos(a * 2.5 - 3.927 + now * .06));
  float one = r - (.42 + open + .3 * sqrt(leaf)), two = r - (.3 + open + .24 * sqrt(abs(sin(a * 2.5 - 3.927 + now * .06))));
  light += petals * (.42 * smoothstep(.02, -.35, one) + .5 * exp(-abs(one) * 26.) + .3 * exp(-abs(two) * 22.));
  vec3 color = mix(tint, deep, clamp(smoothstep(.1, .85, r) + paper * .55, 0., 1.));
  color = mix(color, spectrum(a / 6.2832 * 2. + r * .6 - now * .08), rainbow * rainbow * .65 * smoothstep(.2, .6, r));
  // embers and gold dust go up, stars stay and twinkle
  float dots = 0.;
  if (embers > 0.) for (int i = 0; i < 16; i++) {
    float n = float(i) + 1., life = fract(now * (.1 + .1 * grain(vec2(n, 1.))) + grain(vec2(n, 2.)));
    vec2 v = at - vec2((grain(vec2(n, 3.)) - .5) * 1.4 + .06 * sin(now * 1.4 + n * 2.), -.75 + 1.6 * life);
    float big = .012 + .012 * grain(vec2(n, 4.));
    dots += embers * exp(-dot(v, v) / (big * big)) * sin(life * 3.1416) * (.7 + .3 * sin(now * 9. + n * 5.));
  }
  if (stars > 0.) dots += stars * glitter(at * 9. + 40., now * 1.2, 0.) * smoothstep(.3, .5, r) * 1.3;
  // the medal has landed: a ring of light runs out
  float ring = 0.;
  if (hit >= 0.) {
    float far = 1. - exp(-hit * 2.6), left = exp(-hit * 2.4), e = r - far;
    ring = left * (exp(-e * e * 900.) + .5 * exp(-e * e * 60.) * step(e, 0.)) * 1.3 + left * left * warm * .6;
  }
  gl_FragColor = paint(mix(color, mix(tint, deep, paper), clamp(dots, 0., 1.)), (light + ring + dots * 1.3) * out_ * power);
}`

const FACE = `
precision highp float;
varying vec2 at;
uniform float now, lean, sweep, rainbow, reveal; uniform vec3 tint, deep;
${TOOLS}${NOISE}${FOIL}
void main() {
  vec4 light = foil(at, now, lean, sweep, tint, rainbow);
  if (reveal < 1.) {                                            // the coin comes down as glowing metal, and the picture burns out of it
    float r = length(at), n = cloud(at * 4. + 9.) * .6 + cloud(at * 10.) * .25 + r * .15, left = n - reveal * 1.15 + .02;
    // liquid metal: bright veins that bend round each other
    vec2 q = at * 1.6 + vec2(sin(at.y * 3. + now * 1.9), cos(at.x * 3.4 - now * 1.6)) * .45;
    q += vec2(sin(q.y * 4.1 - now * 1.3), cos(q.x * 3.7 + now * 1.1)) * .3;
    float vein = 1. - abs(sin(q.x * 2.6 + q.y * 2.1 + now * .8)), glow = .5 + .5 * sin(q.x * 1.9 - q.y * 2.4);
    vec3 hot = mix(mix(deep, tint, .3 + .6 * glow), vec3(1.), .75 * vein * vein * vein);
    hot *= 1. - .3 * smoothstep(.6, 1., r);
    float cover = smoothstep(0., .03, left), edge = exp(-abs(left) * 22.) * smoothstep(0., .08, reveal);
    float solid = clamp(max(cover, edge), 0., 1.) * (1. - smoothstep(.97, 1., r));
    light = vec4(mix(hot, vec3(1., .96, .85), edge), 1.) * solid + light * (1. - solid);
  }
  gl_FragColor = light;
}`

// On the floor, where the coin comes down: rings run out like on water
const WAVE = `
precision highp float;
varying vec2 at;
uniform float now, hit, paper, power; uniform vec3 tint, deep;
${TOOLS}${NOISE}${PAINT}
void main() {
  float r = length(at), light = 0.;
  for (int i = 0; i < 3; i++) {
    float t = hit - float(i) * .16, e = r - .95 * (1. - exp(-max(t, 0.) * 2.2));
    light += step(0., t) * exp(-e * e * 700.) * exp(-t * 2.4) * (1. - float(i) * .25);
  }
  light *= step(0., hit);
  // the medal's own light on the floor, moving like light under water
  vec2 q = at * 5. + vec2(cloud(at * 3. + now * .3), cloud(at * 3. - now * .25 + 7.)) * 1.6;
  float web = abs(cloud(q) - .5) + abs(cloud(q * 1.7 + 3.) - .5) * .6;
  light += (.3 * exp(-r * r * 3.5) + .75 * exp(-web * 11.) * exp(-r * r * 2.5)) * power;
  gl_FragColor = paint(mix(tint, deep, r), light * (1. - smoothstep(.8, 1., r)));
}`

// Behind the coin while it falls: a comet's tail; when it lands: a pillar of light that thins out. y: -1 at the coin, 1 at the top
const TRAIL = `
precision highp float;
varying vec2 at;
uniform float now, hit, paper, fall; uniform vec3 tint, deep;
${TOOLS}${NOISE}${PAINT}
void main() {
  float up = at.y * .5 + .5, x = abs(at.x), ends = smoothstep(0., .2, up) * (1. - smoothstep(.55, 1., up)) * (1. - smoothstep(.8, 1., x));
  float torn = cloud(vec2(at.x * 5., up * 5. - now * 9.)) * .6 + cloud(vec2(at.x * 13., up * 11. - now * 16.)) * .4;
  float wide = .55 * (1. - up * .75), tail = exp(-x * x / (wide * wide)) * smoothstep(up * .85, up * .85 + .3, torn + .25);
  float core = exp(-x * x * 60. / (1.2 - up)) * (1. - up);
  float dust = glitter(vec2(at.x * 5., up * 12. - now * 6.), now * 2., 0.) * exp(-x * x * 5.);
  float light = fall * (tail * .8 + core * .9 + dust);
  if (hit >= 0.) {
    float left = exp(-hit * 2.8), thin = .3 * exp(-hit * 2.4) + .05;
    light += left * exp(-x * x / (thin * thin)) * (.7 + .3 * torn) * 1.1;
  }
  gl_FragColor = paint(mix(mix(tint, deep, up), vec3(1.), .35 * core), light * ends);
}`

// Little lights that circle the medal, one for each of its levels, each with a tail
const ORBIT = `
precision highp float;
varying vec2 at;
uniform float now, hit, paper, level, shown; uniform vec3 tint, deep;
${TOOLS}${PAINT}
void main() {
  float r = length(at), a = atan(at.y, at.x), light = 0.;
  for (int i = 0; i < 5; i++) {
    float n = float(i); if (n >= level) break;
    float head = now * 1.5 + n * 6.2832 / level, back = mod(head - a, 6.2832);
    float e = r - .8 - .05 * sin(a * 2. + n * 1.3 + now * .6);
    light += exp(-back * 2.1) * exp(-e * e * 1500. / (1. + 2. * exp(-back * 5.))) * 1.2;
    vec2 v = at - vec2(cos(head), sin(head)) * (.8 + .05 * sin(head * 2. + n * 1.3 + now * .6));
    light += 1.4 * exp(-dot(v, v) * 500.) + .5 * exp(-dot(v, v) * 60.);
  }
  gl_FragColor = paint(mix(tint, deep, paper), light * shown * (1. - smoothstep(.94, 1., r)));
}`

const LAID = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }

// The light of one scene, or null on a phone that doesn't get it. onOff: it was taken away, show the plain things again.
export function createMedalLight(renderer, { dark = false, onOff } = {}) {
  if (rest || !canLights()) return null
  try { localStorage.removeItem(REFUSED) } catch { /* private mode */ }
  const num = v => ({ value: v }), col = () => ({ value: new THREE.Vector3(1, 1, 1) })
  const u = { now: num(0), hit: num(-1), power: num(1), paper: num(dark ? 0 : 1), lean: num(0), sweep: num(-2), tint: col(), deep: col(),
    rainbow: num(0), rays: num(0), swirl: num(0), petals: num(0), embers: num(0), stars: num(0),
    reveal: num(1), fall: num(0), level: num(1), shown: num(0) }
  const made = [], metals = [], speed = pace(SLOW_FRAME, 40, 12)
  let on = true, landed = -1, refused = false
  let waits = -1, revealed = null           // since when the coin is on its way, and when its picture came out
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    if (gl.isContextLost()) return
    refused = true
    try { localStorage.setItem(REFUSED, `3D medal: ${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''}`.trim().slice(0, 300)) } catch { /* private mode */ }
  }

  const lay = (geometry, fragmentShader, name, uniforms = u) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, vertexShader: FLAT, fragmentShader, uniforms, ...LAID }))
    made.push(mesh)
    return mesh
  }
  function off() {
    if (!on) return
    on = false; rest = true
    made.forEach(m => { m.visible = false })
    metals.forEach(m => { m.onBeforeCompile = () => {}; m.needsUpdate = true })
    onOff?.()
  }
  return {
    get on() { return on },
    look(id, tier, level = 1) {
      u.level.value = Math.min(5, level)
      const { tint, deep, ...more } = lookOf(id, tier)
      u.tint.value.set(...tint); u.deep.value.set(...deep)
      for (const key in more) u[key].value = more[key]
    },
    aura: size => lay(new THREE.PlaneGeometry(size, size), AURA, 'medal-aura'),
    wave: size => lay(new THREE.PlaneGeometry(size, size), WAVE, 'medal-wave'),
    trail: (width, height) => lay(new THREE.PlaneGeometry(width, height), TRAIL, 'medal-trail'),
    orbit: size => lay(new THREE.PlaneGeometry(size, size), ORBIT, 'medal-orbit'),
    // the newest coin's picture is the one that comes out of the metal; those before it stay as they are
    foil(radius) {
      u.reveal = num(0)
      return lay(new THREE.PlaneGeometry(radius * 2, radius * 2), FACE, 'medal-foil', { ...u })
    },
    // glints on a material of three.js: the same band of light runs over the rim, and grains in the metal flash
    metal(material, size) {
      if (!on) return
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, { glintNow: u.now, glintLean: u.lean, glintSweep: u.sweep, glintTint: u.tint, glintRainbow: u.rainbow, glintSize: num(size) })
        shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec3 vGlint;\nvoid main() {\n  vGlint = position;')
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', `varying vec3 vGlint; uniform float glintNow, glintLean, glintSweep, glintRainbow, glintSize; uniform vec3 glintTint;${TOOLS}\nvoid main() {`)
          .replace('#include <opaque_fragment>', `{
            vec2 g = vGlint.xy / glintSize;
            float run = dot(g, vec2(.86, -.5)), band = bell((run - glintSweep) * 3.);
            vec3 film = spectrum(run * .7 + atan(g.y, g.x) * .16 * 2. + glintLean) * glintRainbow;
            outgoingLight += mix(glintTint, vec3(1.), .4) * band * .5 + film * (.1 + .35 * band) + vec3(1.) * glitter(g * 8., glintNow, glintLean) * 1.2;
          }
          #include <opaque_fragment>`)
      }
      material.needsUpdate = true
      metals.push(material)
    },
    coming(t) { waits = t; revealed = null },          // a new coin is on its way
    hit(t) { landed = t; revealed ??= t },              // it is here
    ring(t) { landed = t },                             // it was tapped
    falling(k) { u.fall.value += (k - u.fall.value) * .35 },
    // t: the scene's clock in s, ms: how long the last frame really took, lean: how far the coin is turned (radians)
    tick(t, ms, lean = 0, power = 1) {
      if (!on) return
      if (refused || (ms && speed.slow(ms))) { off(); return }
      const pass = (t % 4.6) / 1.5                                   // a band of light crosses every few seconds
      u.now.value = t; u.lean.value = lean; u.power.value = power
      u.sweep.value = (pass < 1 ? -1.9 + 3.8 * pass : 1.9) + Math.sin(lean) * 1.6
      if (revealed == null && t - waits > 4) revealed = t                // never a covered picture for long
      u.reveal.value = revealed == null ? 0 : Math.min(1, Math.max(0, (t - revealed - .12) / 1.1))
      u.shown.value = Math.min(1, Math.max(0, revealed == null ? 0 : (t - revealed - .5) / .8))
      u.hit.value = landed < 0 || t - landed > 3 ? -1 : t - landed
    },
  }
}
