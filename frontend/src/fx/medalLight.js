// The shaders of a medal in 3D, for the coin (medal3d.js) and the cat's scene (celebrate3d.js): light behind it in the
// manner of its kind, foil on its face, glints on its metal, and a wave of light when it lands.
// Only on phones that pass canLights(). Everything here is laid over a medal that is complete without it: when the phone
// refuses a shader or draws too slowly, `off()` takes it away and the plain medal goes on.
import * as THREE from 'three'
import { canLights, pace } from './capable'
import { FOIL, REFUSED, TOOLS, lookOf } from './medalGlsl'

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
    ring = left * (exp(-e * e * 900.) + .5 * exp(-e * e * 60.) * step(e, 0.)) * 1.3 + left * left * warm * 1.2;
  }
  gl_FragColor = paint(mix(color, mix(tint, deep, paper), clamp(dots, 0., 1.)), (light + ring + dots * 1.3) * out_ * power);
}`

const FACE = `
precision highp float;
varying vec2 at;
uniform float now, lean, sweep, rainbow; uniform vec3 tint;
${TOOLS}${FOIL}
void main() { gl_FragColor = foil(at, now, lean, sweep, tint, rainbow); }`

// On the floor, where the coin comes down: rings run out like on water
const WAVE = `
precision highp float;
varying vec2 at;
uniform float hit, paper; uniform vec3 tint, deep;
${TOOLS}${PAINT}
void main() {
  float r = length(at), light = 0.;
  for (int i = 0; i < 3; i++) {
    float t = hit - float(i) * .16, e = r - .95 * (1. - exp(-max(t, 0.) * 2.2));
    light += step(0., t) * exp(-e * e * 700.) * exp(-t * 2.4) * (1. - float(i) * .25);
  }
  gl_FragColor = paint(mix(tint, deep, r), light * step(0., hit) * (1. - smoothstep(.8, 1., r)));
}`

const LAID = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }

// The light of one scene, or null on a phone that doesn't get it. onOff: it was taken away, show the plain things again.
export function createMedalLight(renderer, { dark = false, onOff } = {}) {
  if (rest || !canLights()) return null
  try { localStorage.removeItem(REFUSED) } catch { /* private mode */ }
  const num = v => ({ value: v }), col = () => ({ value: new THREE.Vector3(1, 1, 1) })
  const u = { now: num(0), hit: num(-1), power: num(1), paper: num(dark ? 0 : 1), lean: num(0), sweep: num(-2), tint: col(), deep: col(),
    rainbow: num(0), rays: num(0), swirl: num(0), petals: num(0), embers: num(0), stars: num(0) }
  const made = [], metals = [], speed = pace(SLOW_FRAME, 40, 12)
  let on = true, landed = -1, refused = false
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    if (gl.isContextLost()) return
    refused = true
    try { localStorage.setItem(REFUSED, `3D medal: ${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''}`.trim().slice(0, 300)) } catch { /* private mode */ }
  }

  const lay = (geometry, fragmentShader, name) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name, vertexShader: FLAT, fragmentShader, uniforms: u, ...LAID }))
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
    look(id, tier) {
      const { tint, deep, ...more } = lookOf(id, tier)
      u.tint.value.set(...tint); u.deep.value.set(...deep)
      for (const key in more) u[key].value = more[key]
    },
    aura: size => lay(new THREE.PlaneGeometry(size, size), AURA, 'medal-aura'),
    wave: size => lay(new THREE.PlaneGeometry(size, size), WAVE, 'medal-wave'),
    foil: radius => lay(new THREE.PlaneGeometry(radius * 2, radius * 2), FACE, 'medal-foil'),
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
    hit(t) { landed = t },
    // t: the scene's clock in s, ms: how long the last frame really took, lean: how far the coin is turned (radians)
    tick(t, ms, lean = 0, power = 1) {
      if (!on) return
      if (refused || (ms && speed.slow(ms))) { off(); return }
      const pass = (t % 4.6) / 1.5                                   // a band of light crosses every few seconds
      u.now.value = t; u.lean.value = lean; u.power.value = power
      u.sweep.value = (pass < 1 ? -1.9 + 3.8 * pass : 1.9) + Math.sin(lean) * 1.6
      u.hit.value = landed < 0 || t - landed > 3 ? -1 : t - landed
    },
  }
}
