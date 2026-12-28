// The "new badge" moment: the app's cat, animated frame by frame with its own drawings
// (spriteCat.js), walks into a three.js scene and sits; the badge coin drops from the
// sky and the cat looks up at it, cheers when it lands, then lies down with it (bronze,
// silver) or jumps for joy and waves (gold, pink). Petals fall, sparkles burst.
// Afterwards the cat stays: it breathes, blinks, swishes its tail, looks toward your
// finger, purrs when tapped; the coin spins when tapped. More badges at once: the old
// coin floats away and the next one drops.
//
// createCelebration(container, opts) → { show(badge), skip(), tap(e), dispose(), at(t) }
//   badge = { photo, tier, ribbon: [light, dark], ending: 'loaf' | 'sit' }
import * as THREE from 'three'
import { loadCat, makeSpriteCat } from './spriteCat'
import { createMedalLight } from '../fx/medalLight'

const METAL = {
  bronze: ['#d3874a', '#f7dcc3'], silver: ['#c3ccda', '#eef1f7'], gold: ['#f2b630', '#fff0c4'],
  sakura: ['#f27aa8', '#ffe0ec'], locked: ['#a7adb8', '#e4e6ea'],
}
const PETALS = { sakura: ['#ffb7cf', '#ff8fb5', '#fff'], gold: ['#ffd65c', '#fff3c4', '#ffb347'], def: ['#ffd65c', '#8fd3ff', '#ff9fb3', '#b6f09c'] }

const clamp01 = v => Math.min(1, Math.max(0, v))
const ease = p => p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
const easeOut = p => 1 - Math.pow(1 - p, 3)
const bounce = p => {
  const n = 7.5625, d = 2.75
  if (p < 1 / d) return n * p * p
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375
  return n * (p -= 2.625 / d) * p + 0.984375
}
const seg = (t, a, b) => clamp01((t - a) / (b - a))
const lerp = THREE.MathUtils.lerp

const line = '#73422c'
const toonGrad = (() => { const t = new THREE.DataTexture(new Uint8Array([214, 214, 214, 255, 255, 255, 255, 255]), 2, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t })()
const toon = color => new THREE.MeshToonMaterial({ color, gradientMap: toonGrad })
function part(geo, mat, { outline = 0.03, parent } = {}) {
  const m = new THREE.Mesh(geo, mat)
  if (outline) { const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: line, side: THREE.BackSide })); o.scale.setScalar(1 + outline * 2); m.add(o) }
  if (parent) parent.add(m)
  return m
}

function canvasTex(size, draw) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  draw(cv.getContext('2d'), size)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
const glowTex = color => canvasTex(128, (g, s) => {
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  grd.addColorStop(0, color); grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd; g.fillRect(0, 0, s, s)
})
const raysTex = color => canvasTex(512, (g, s) => {
  const c = s / 2
  g.translate(c, c)
  for (let i = 0; i < 14; i++) {
    g.rotate(Math.PI / 7); g.beginPath(); g.moveTo(0, 0); g.lineTo(c, -c * 0.13); g.lineTo(c, c * 0.13); g.closePath()
    g.fillStyle = color; g.fill()
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'
  const f = g.createRadialGradient(c, c, 0, c, c, c)
  f.addColorStop(0, 'rgba(0,0,0,.9)'); f.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = f; g.fillRect(0, 0, s, s)
})
const heartTex = () => canvasTex(128, g => {
  g.fillStyle = '#ff6f9f'; g.strokeStyle = '#3b2a1e'; g.lineWidth = 7
  g.beginPath(); g.moveTo(64, 108)
  g.bezierCurveTo(10, 70, 14, 22, 44, 22); g.bezierCurveTo(56, 22, 62, 32, 64, 40)
  g.bezierCurveTo(66, 32, 72, 22, 84, 22); g.bezierCurveTo(114, 22, 118, 70, 64, 108); g.closePath()
  g.fill(); g.stroke()
})
// the coin's face: a paw, then the badge's own picture (photo: a promise of its address) as soon as it's here
function faceTex(light, photo) {
  const tex = canvasTex(512, (g, s) => {
    g.fillStyle = light; g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); g.fill()
    g.scale(2, 2); g.globalAlpha = 0.3; paw(g, s / 4); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1
  })
  photo?.then(async url => {
    if (!url) return
    const img = new Image()
    img.src = url
    await img.decode()
    const g = tex.image.getContext('2d'), s = tex.image.width
    g.save(); g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.clip()
    g.fillStyle = light; g.fillRect(0, 0, s, s)
    g.drawImage(img, 0, 0, s, s); g.restore()
    tex.needsUpdate = true
  }).catch(() => {})
  return tex
}
// a paw print, about 90 px wide, around (c, c + 14)
function paw(g, c) {
  g.fillStyle = '#3b2a1e'
  const pad = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill() }
  pad(c, c + 14, 30, 24); pad(c - 34, c - 20, 11, 14); pad(c - 12, c - 40, 11, 14); pad(c + 12, c - 40, 11, 14); pad(c + 34, c - 20, 11, 14)
}
const backTex = (rim, light) => canvasTex(256, (g, s) => {
  const c = s / 2
  g.fillStyle = light; g.fillRect(0, 0, s, s)
  g.strokeStyle = rim; g.lineWidth = 8; g.beginPath(); g.arc(c, c, c * 0.8, 0, Math.PI * 2); g.stroke()
  paw(g, c)
})

// a coin: the face is the badge, a metal rim, two ribbon tails underneath
function makeCoin({ photo, tier = 'gold', ribbon }, shine) {
  const [rim, light] = METAL[tier] || METAL.gold
  const R = 0.32
  const g = new THREE.Group()
  const spin = new THREE.Group()          // turns around its own axis
  g.add(spin)
  const metal = toon(rim)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.09, 48, 1),
    [metal, new THREE.MeshBasicMaterial({ map: faceTex(light, photo) }), new THREE.MeshBasicMaterial({ map: backTex(rim, light) })])
  disc.rotation.x = Math.PI / 2
  // caps: turn the face texture upright
  disc.material[1].map.center.set(0.5, 0.5); disc.material[1].map.rotation = Math.PI / 2
  disc.material[2].map.center.set(0.5, 0.5); disc.material[2].map.rotation = -Math.PI / 2
  spin.add(disc)
  part(new THREE.TorusGeometry(R, 0.055, 12, 48), metal, { parent: spin, outline: 0.04 })
  if (shine?.on) {
    shine.metal(metal, R)
    const foil = shine.foil(R * 0.94)
    foil.position.z = 0.047
    spin.add(foil)
    const orbit = shine.orbit(R * 3.7), trail = shine.trail(1.1, 3.4)
    orbit.position.z = -0.12; trail.position.set(0, 1.45, -0.14)
    g.add(orbit, trail)
  }
  // ribbon tails
  if (ribbon) {
    const shape = new THREE.Shape()
    shape.moveTo(-0.08, 0); shape.lineTo(0.08, 0); shape.lineTo(0.08, -0.3); shape.lineTo(0, -0.24); shape.lineTo(-0.08, -0.3); shape.closePath()
    const geo = new THREE.ShapeGeometry(shape)
    for (const s of [-1, 1]) {
      const m = part(geo, new THREE.MeshToonMaterial({ color: ribbon[0], side: THREE.DoubleSide }), { outline: 0 })
      m.position.set(s * 0.1, -0.14, -0.05); m.rotation.z = s * 0.28
      spin.add(m)
    }
  }
  g.userData = { spin, R, disc }
  return g
}

export function webglOK() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
}

export function createCelebration(container, { reduced = false, layout = () => 'portrait', onCard, onFail } = {}) {
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  gl.outputColorSpace = THREE.SRGBColorSpace
  container.appendChild(gl.domElement)
  gl.domElement.className = 'cele-canvas'
  gl.domElement.addEventListener('webglcontextlost', () => { if (!over) onFail?.() })

  let over = false
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
  scene.add(new THREE.HemisphereLight('#ffffff', '#ffd8b0', 1.5))
  const sun = new THREE.DirectionalLight('#ffffff', 1.7)
  sun.position.set(3, 5, 4)
  scene.add(sun)

  // stage: a sunburst behind, a soft spot on the floor, the cat's shadow
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: raysTex('#fff3c4'), transparent: true, depthWrite: false, opacity: 0 }))
  rays.position.set(0, 0.9, -1.6)
  scene.add(rays)
  // on phones that get them, the light effects take the sunburst's place (fx/medalLight.js), and give it back if they fail
  const light = createMedalLight(gl, { dark: true, onOff: () => { rays.visible = true } })
  if (light) {
    const aura = light.aura(6), wave = light.wave(3.2)
    aura.position.copy(rays.position)
    wave.rotation.x = -Math.PI / 2; wave.position.set(0.62, 0.004, 0.45)
    scene.add(aura, wave)
    rays.visible = false
  }
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,255,255,.95)'), transparent: true, depthWrite: false }))
  spot.rotation.x = -Math.PI / 2; spot.position.y = 0.001
  scene.add(spot)
  const catShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: glowTex('rgba(60,40,30,.4)'), transparent: true, depthWrite: false }))
  catShadow.rotation.x = -Math.PI / 2; catShadow.position.y = 0.003
  scene.add(catShadow)

  let cat = null
  const pending = []
  loadCat().then(() => {
    cat = makeSpriteCat()
    cat.play('walk')
    cat.root.position.x = START_X()
    scene.add(cat.root)
    pending.splice(0).forEach(b => show(b))
  }).catch(() => onFail?.())                    // pictures didn't load: the plain card instead

  // petals: one instanced mesh
  const PN = reduced ? 0 : 70
  const petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }), Math.max(PN, 1))
  petals.count = 0
  scene.add(petals)
  const pState = Array.from({ length: PN }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }))
  const dummy = new THREE.Object3D()
  let petalsOn = 0
  function startPetals(tier) {
    const cols = PETALS[tier] || PETALS.def
    pState.forEach((s, i) => {
      s.p.set((Math.random() - 0.5) * 4.5, 3 + Math.random() * 3, (Math.random() - 0.5) * 2)
      s.v.set((Math.random() - 0.5) * 0.25, -0.5 - Math.random() * 0.5, 0)
      s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)
      s.w.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
      petals.setColorAt(i, new THREE.Color(cols[i % cols.length]))
    })
    if (petals.instanceColor) petals.instanceColor.needsUpdate = true
    petals.count = PN
    petalsOn = 1
  }

  // sparkles when the coin lands, and a puff when the cat changes pose
  const SN = 40
  const sparkGeo = new THREE.BufferGeometry()
  sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SN * 3), 3))
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.16, map: glowTex('rgba(255,236,150,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  sparks.visible = false
  scene.add(sparks)
  const sparkV = Array.from({ length: SN }, () => new THREE.Vector3())
  let sparkT = -1
  function burst(at, power = 2.2) {
    const pos = sparkGeo.attributes.position
    for (let i = 0; i < SN; i++) {
      pos.setXYZ(i, at.x, at.y, at.z)
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.8 + 0.2
      sparkV[i].set(Math.cos(a) * u * power, Math.sin(a) * u * power + 1, (Math.random() - 0.5))
    }
    pos.needsUpdate = true
    sparks.visible = true; sparkT = 0
  }

  // hearts when petted
  const hMat = new THREE.SpriteMaterial({ map: heartTex(), transparent: true, depthWrite: false })
  const hearts = []
  function heart() {
    if (!cat) return
    const s = new THREE.Sprite(hMat.clone())
    s.position.set(cat.root.position.x + (Math.random() - 0.5) * 0.5, cat.height() * 0.92, 0.3)
    s.scale.setScalar(0.22)
    s.userData.t = 0
    scene.add(s); hearts.push(s)
  }

  // ── the timeline ──
  let coin = null, oldCoin = null
  let mode = 'wait'       // 'wait' | 'intro' | 'next' | 'idle'
  let t0 = 0, now = 0, ending = 'loaf', did = {}, idleAt = 0, tailAt = 0
  const START_X = () => -(visibleWidth() / 2 + 0.7)
  const FLOOR_COIN = new THREE.Vector3(0.62, 0.3, 0.45)       // beside the sitting cat
  const PAWS_COIN = new THREE.Vector3(0, 0.24, 0.6)           // in front of the lying cat's paws

  function show(badge) {
    if (!cat) { pending.push(badge); return }
    const { id, level, photo, tier = 'gold', ribbon, ending: end = 'loaf' } = badge
    if (oldCoin) scene.remove(oldCoin)
    if (coin) { oldCoin = coin }
    light?.look(id, tier, level)
    light?.coming(now)
    coin = makeCoin({ photo, tier, ribbon }, light)
    coin.position.set(0, 6, FLOOR_COIN.z)
    coin.userData.tier = tier
    scene.add(coin)
    if (light?.on) gl.compile(scene, camera)          // now, not in the middle of the fall
    ending = end
    rays.material.map = raysTex((METAL[tier] || METAL.gold)[1]); rays.material.needsUpdate = true
    // "Next" can be tapped while the cat still cheers for the last medal: what was planned for that one is dropped
    const here = mode === 'idle' || mode === 'next' || (mode === 'intro' && now - t0 > 1.6)
    timers.length = 0
    t0 = now
    did = {}
    if (here) { mode = 'next'; cat.setWalk(0); cat.root.position.x = 0; startPetals(tier) }
    else mode = 'intro'
    if (reduced) skip()
  }
  function skip() {
    if (mode === 'intro') { t0 = now - 6.5; did.skipped = 1 }
    else if (mode === 'next') t0 = now - 3.4
  }
  // the moment of one medal is over; `own` is its `did`: a late end of the medal before it changes nothing
  const rest = own => { if (own === did) { mode = 'idle'; idleAt = now } }
  const once = (key, fn) => { if (!did[key]) { did[key] = 1; fn() } }
  const lying = () => cat.frame.startsWith('lie')
  // the coin falls from the sky between `from` and `to`, bounces, and rests beside the cat
  // (or in front of its paws once it lies down)
  function dropCoin(t, from, to) {
    const down = cat.frame === 'lie-3' || cat.frame === 'lie-4'     // once it's really lying down
    const rest = ending === 'loaf' && down ? PAWS_COIN : FLOOR_COIN
    const fall = seg(t, from, to)
    coin.position.x += (rest.x - coin.position.x) * (fall > 0.95 ? 0.15 : 1)
    coin.position.z += (rest.z - coin.position.z) * (fall > 0.95 ? 0.15 : 1)
    coin.position.y = t < from ? 6 : lerp(5.5, rest.y, bounce(fall))
    coin.scale.setScalar(coin.scale.x + ((rest === PAWS_COIN ? 0.7 : 0.85) - coin.scale.x) * 0.15)
    coin.userData.spin.rotation.y = (1 - easeOut(fall)) * 14
    light?.falling(t > from && fall < 0.36 ? 1 : 0)
    return fall
  }
  function landed() {
    light?.hit(now)
    burst(new THREE.Vector3(coin.position.x, 0.3, coin.position.z)); startPetals(coin.userData.tier)
    window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light')
  }
  // the end of the moment: lie down with the coin, or jump and wave
  function finale(onEnd) {
    if (ending === 'loaf') {
      cat.play('lie', () => { cat.still('lie-4'); heart(); onEnd() })
    } else {
      cat.play('jump', () => cat.play('wave'))       // the jump takes about a second
      setT(0.27, () => cat.hop(2.6))                  // off the ground on the "in the air" frame
      setT(2.7, () => { cat.still('look-5'); onEnd() })
    }
  }
  // tiny scheduler on the scene clock (so frozen tests and the app behave the same)
  const timers = []
  function setT(after, fn) { timers.push({ at: now + after, fn }) }
  function runTimers() {
    for (let i = timers.length - 1; i >= 0; i--) if (now >= timers[i].at) { const { fn } = timers[i]; timers.splice(i, 1); fn() }
  }

  // the first badge
  function intro(t) {
    const W = START_X()
    if (t < 1.6) {                                   // walks in (the walk cycle)
      cat.setWalk(1)
      cat.root.position.x = lerp(W, 0, easeOut(seg(t, 0, 1.6)))
    } else {
      cat.setWalk(0); cat.root.position.x = 0
      once('sit', () => { cat.squash(-0.28); cat.still('look-5') })
    }
    if (t >= 1.8) once('up', () => cat.still('look-1'))           // looks up at the coin
    const fall = dropCoin(t, 1.85, 2.75)
    if (fall > 0.36) once('land', () => { landed(); cat.still('jump-1'); cat.hop(1.5) })   // cheers
    if (t >= 3.15) once('finale', () => { const own = did; finale(() => rest(own)) })
    rays.material.opacity = 0.75 * ease(seg(t, 2.4, 3.2))
    if (t > 2.9) once('card', () => onCard?.())
    if (did.skipped && !did.jumped) {                  // skipped: go straight to the end pose
      did.jumped = 1; timers.length = 0
      cat.root.position.x = 0; cat.setWalk(0)
      cat.still(ending === 'loaf' ? 'lie-4' : 'look-5')
      did.finale = 1; mode = 'idle'; idleAt = now
      coin.position.copy(ending === 'loaf' ? PAWS_COIN : FLOOR_COIN); coin.scale.setScalar(ending === 'loaf' ? 0.7 : 0.85)
      coin.userData.spin.rotation.y = 0
      once('land', landed); once('card', () => onCard?.())
    }
  }
  // a later badge: the old coin floats up, the new one drops
  function next(t) {
    if (oldCoin) {
      const k = seg(t, 0, 0.7)
      oldCoin.position.y += 0.06 + k * 0.1
      oldCoin.userData.spin.rotation.y += 0.25
      oldCoin.scale.multiplyScalar(0.97)
      if (k >= 1) { scene.remove(oldCoin); oldCoin = null }
    }
    // sitting: look up at it; lying: stay down, purr when it lands
    if (!lying() && t > 0.3 && t < 1.2) once('up', () => cat.still('look-1'))
    const fall = dropCoin(t, 0.3, 1.2)
    if (fall > 0.36) once('land', () => {
      landed(); heart()
      if (lying()) cat.purr(); else { cat.still('jump-1'); cat.hop(1.4) }
    })
    if (t > 1.5) once('end', () => {
      const own = did
      // a different ending from the last badge: get up, or lie down
      if (ending === 'loaf' && !lying()) cat.play('lie', () => { cat.still('lie-4'); rest(own) })
      else if (ending !== 'loaf' && lying()) cat.play('rise', () => { cat.play('jump', () => { cat.play('wave'); setT(1.6, () => { cat.still('look-5'); rest(own) }) }) })
      else if (ending !== 'loaf') { cat.play('wave'); setT(1.6, () => { cat.still('look-5'); rest(own) }) }
      else rest(own)
    })
    if (t > 0.9) once('card', () => onCard?.())
  }
  // idle: sitting, it swishes its tail now and then and looks toward your finger
  function idle() {
    if (lying() || cat.busy) return
    const L = cat.lookAt
    const want = L.y > 0.55 ? 'look-1' : L.x < -0.35 ? 'look-2' : L.x > 0.35 ? 'look-3' : Math.abs(L.x) > 0.15 && L.y > 0.2 ? 'look-4' : 'look-5'
    if (now > tailAt && want === 'look-5' && now - idleAt > 1.5) { tailAt = now + 4 + Math.random() * 3; cat.play('tail'); return }
    cat.still(want)
  }

  // ── camera framing: the cat stands in the part of the screen the card leaves free ──
  let W = 1, Hh = 1
  function visibleWidth() { return 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect }
  function resize() {
    W = container.clientWidth || 1; Hh = container.clientHeight || 1
    gl.setSize(W, Hh, false)
    camera.aspect = W / Hh
    const side = layout() === 'side'
    const fx = side ? 0.5 : 1, fy = side ? 1 : 0.46
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const d = Math.max(2.3 / (2 * tan * fy), 2.6 / (2 * tan * camera.aspect * fx), 6)
    camera.position.set(0, d * 0.2, d)
    camera.lookAt(0, 0.7, 0)
    camera.setViewOffset(W, Hh, side ? W * 0.24 : 0, side ? 0 : Hh * 0.22, W, Hh)
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(container)

  // ── touch: the head tilts toward the finger, tapping pets the cat or spins the coin ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  function toNdc(e) {
    const r = gl.domElement.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  function onMove(e) {
    if (mode !== 'idle' || !cat) return
    toNdc(e)
    const c = cat.root.position.clone(); c.y = cat.height() * 0.7
    const h = c.project(camera)
    cat.look((ndc.x - h.x) * 1.6, (ndc.y - h.y) * 1.6)
  }
  function onTap(e) {
    if (mode === 'intro' || mode === 'next') { skip(); return true }
    if (!cat) return false
    toNdc(e); ray.setFromCamera(ndc, camera)
    if (coin && ray.intersectObject(coin, true).length) { coin.userData.extra = 1; light?.ring(now); return true }
    if (cat.hit(ray)) {
      if (!lying() && !cat.busy) cat.still('look-5')      // the purr face fits the front-facing frames
      cat.purr(); cat.hop(1.2); heart(); heart()
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('soft')
      return true
    }
    return false
  }
  gl.domElement.addEventListener('pointermove', onMove)

  // ── frame loop ──
  let raf = 0, last = performance.now(), frozen = null
  function step(dt, ms = 0) {
    now += dt
    const t = now - t0
    runTimers()
    if (cat && coin) {
      if (mode === 'intro') intro(t)
      else if (mode === 'next') next(t)
      else if (coin.userData.extra) {                  // a tapped coin spins once
        coin.userData.extraA = (coin.userData.extraA || 0) + dt * 9
        coin.userData.spin.rotation.y = coin.userData.extraA
        if (coin.userData.extraA >= Math.PI * 2) { coin.userData.extra = 0; coin.userData.extraA = 0; coin.userData.spin.rotation.y = 0 }
      }
      if (mode === 'idle') { coin.userData.spin.rotation.z = Math.sin(now * 1.3) * 0.04; idle() }
    }
    if (cat) {
      cat.update(now, dt, camera)
      catShadow.position.x = cat.root.position.x
      catShadow.scale.set(Math.min(1.4, cat.width()) * 1.1, 0.6, 1)
    }
    rays.rotation.z += dt * 0.15
    if (petalsOn) {
      for (let i = 0; i < PN; i++) {
        const s = pState[i]
        s.p.addScaledVector(s.v, dt)
        s.p.x += Math.sin(now * 1.5 + i) * dt * 0.25
        s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt
        if (s.p.y < -0.2) s.p.y = mode === 'idle' && now - t0 > 8 ? -9 : 4 + Math.random()
        dummy.position.copy(s.p); dummy.rotation.copy(s.r); dummy.updateMatrix()
        petals.setMatrixAt(i, dummy.matrix)
      }
      petals.instanceMatrix.needsUpdate = true
    }
    if (sparkT >= 0) {
      sparkT += dt
      const pos = sparkGeo.attributes.position
      for (let i = 0; i < SN; i++) {
        sparkV[i].y -= dt * 3
        pos.setXYZ(i, pos.getX(i) + sparkV[i].x * dt, pos.getY(i) + sparkV[i].y * dt, pos.getZ(i) + sparkV[i].z * dt)
      }
      pos.needsUpdate = true
      sparks.material.opacity = 1 - clamp01(sparkT / 1.1)
      if (sparkT > 1.1) { sparkT = -1; sparks.visible = false }
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
      const s = hearts[i]
      s.userData.t += dt
      s.position.y += dt * 0.7
      s.position.x += Math.sin(s.userData.t * 5) * dt * 0.2
      s.material.opacity = 1 - clamp01((s.userData.t - 0.6) / 0.6)
      if (s.userData.t > 1.2) { scene.remove(s); s.material.dispose(); hearts.splice(i, 1) }
    }
    light?.tick(now, ms, coin ? coin.userData.spin.rotation.y + Math.sin(now * 0.9) * 0.18 : 0, rays.material.opacity / 0.75)
    gl.render(scene, camera)
  }
  function loop(ts) {
    const last0 = last
    const dt = Math.min(0.25, (ts - last) / 1000)      // real time on a slow phone too: the card waits for the coin
    last = ts
    try { if (frozen == null) step(dt, ts - last0) } catch { onFail?.(); return }      // the plain card instead of a scene that stands still
    raf = requestAnimationFrame(loop)
  }
  raf = requestAnimationFrame(loop)

  return {
    show, skip, tap: onTap,
    // for tests: run to time t after the last show() and stop the clock
    at(t) {
      frozen = t
      const target = t0 + t
      while (now < target - 1e-6) step(Math.min(1 / 60, target - now))
      gl.render(scene, camera)
    },
    dispose() {
      over = true
      cancelAnimationFrame(raf)
      ro.disconnect()
      gl.domElement.removeEventListener('pointermove', onMove)
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => x.dispose?.()) })
      gl.dispose()
      gl.domElement.remove()
    },
  }
}
