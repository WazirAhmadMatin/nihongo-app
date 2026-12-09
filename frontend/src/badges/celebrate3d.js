// The "new badge" moment: the app's cat (its own drawings, spriteCat.js) walks into a
// three.js scene, the badge coin drops from the sky, the cat looks surprised, cheers,
// then lies down holding the coin like its medal (bronze, silver) or jumps for joy and
// waves (gold, pink). Petals fall, sparkles burst. Afterwards the cat stays: it
// breathes, blinks, tilts its head toward your finger, purrs when tapped; the coin
// spins when tapped. More badges at once: the old coin floats away, the next drops.
//
// createCelebration(container, opts) → { show(badge), skip(), tap(e), dispose(), at(t) }
//   badge = { svg, tier, ribbon: [light, dark], ending: 'loaf' | 'sit' }
import * as THREE from 'three'
import { loadCat, makeSpriteCat } from './spriteCat'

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
// the badge drawing (an SVG string) on a round coin face
function faceTex(svg, light) {
  const tex = canvasTex(512, (g, s) => {
    g.fillStyle = light; g.beginPath(); g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2); g.fill()
  })
  if (svg) {
    const img = new Image()
    img.onload = () => {
      const g = tex.image.getContext('2d'), s = tex.image.width
      g.save(); g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.clip()
      g.drawImage(img, 0, 0, s, s); g.restore()
      tex.needsUpdate = true
    }
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  }
  return tex
}
const backTex = (rim, light) => canvasTex(256, (g, s) => {
  const c = s / 2
  g.fillStyle = light; g.fillRect(0, 0, s, s)
  g.strokeStyle = rim; g.lineWidth = 8; g.beginPath(); g.arc(c, c, c * 0.8, 0, Math.PI * 2); g.stroke()
  g.fillStyle = '#3b2a1e'
  const pad = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill() }
  pad(c, c + 14, 30, 24); pad(c - 34, c - 20, 11, 14); pad(c - 12, c - 40, 11, 14); pad(c + 12, c - 40, 11, 14); pad(c + 34, c - 20, 11, 14)
})

// a coin: the face is the badge, a metal rim, two ribbon tails underneath
function makeCoin({ svg, tier = 'gold', ribbon }) {
  const [rim, light] = METAL[tier] || METAL.gold
  const R = 0.32
  const g = new THREE.Group()
  const spin = new THREE.Group()          // turns around its own axis
  g.add(spin)
  const metal = toon(rim)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.09, 48, 1),
    [metal, new THREE.MeshBasicMaterial({ map: faceTex(svg, light) }), new THREE.MeshBasicMaterial({ map: backTex(rim, light) })])
  disc.rotation.x = Math.PI / 2
  // caps: turn the face texture upright
  disc.material[1].map.center.set(0.5, 0.5); disc.material[1].map.rotation = Math.PI / 2
  disc.material[2].map.center.set(0.5, 0.5); disc.material[2].map.rotation = -Math.PI / 2
  spin.add(disc)
  part(new THREE.TorusGeometry(R, 0.055, 12, 48), metal, { parent: spin, outline: 0.04 })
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
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,255,255,.95)'), transparent: true, depthWrite: false }))
  spot.rotation.x = -Math.PI / 2; spot.position.y = 0.001
  scene.add(spot)
  const catShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), new THREE.MeshBasicMaterial({ map: glowTex('rgba(60,40,30,.4)'), transparent: true, depthWrite: false }))
  catShadow.rotation.x = -Math.PI / 2; catShadow.position.y = 0.003
  scene.add(catShadow)

  let cat = null
  const pending = []
  loadCat().then(T => {
    cat = makeSpriteCat(T)
    cat.setPose('walk')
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
    const g = cat.size()
    s.position.set(cat.root.position.x + (Math.random() - 0.5) * 0.5, g.h * 0.95, 0.3)
    s.scale.setScalar(0.22)
    s.userData.t = 0
    scene.add(s); hearts.push(s)
  }

  // ── the timeline ──
  let coin = null, oldCoin = null
  let mode = 'wait'       // 'wait' | 'intro' | 'next' | 'idle'
  let t0 = 0, now = 0, ending = 'loaf', cardSent = false, did = {}
  const START_X = () => -(visibleWidth() / 2 + 0.9)
  const FLOOR_COIN = new THREE.Vector3(0.5, 0.33, 0.55)       // beside the cat, on the floor

  function show(badge) {
    if (!cat) { pending.push(badge); return }
    const { svg, tier = 'gold', ribbon, ending: end = 'loaf' } = badge
    if (coin) { oldCoin = coin; oldCoin.userData.leave = now }
    coin = makeCoin({ svg, tier, ribbon })
    coin.position.set(0, 6, FLOOR_COIN.z)
    coin.userData.tier = tier
    scene.add(coin)
    ending = end
    rays.material.map = raysTex((METAL[tier] || METAL.gold)[1]); rays.material.needsUpdate = true
    t0 = now
    cardSent = false
    did = {}
    if (mode === 'idle') { mode = 'next'; startPetals(tier) }
    else mode = 'intro'
    if (reduced) skip()
  }
  function skip() {
    if (mode === 'intro') t0 = now - 6
    else if (mode === 'next') t0 = now - 3.2
  }
  const once = (key, fn) => { if (!did[key]) { did[key] = 1; fn() } }
  // where the coin rests at the end: the medal in the loaf drawing, or the floor beside the cat
  function restAt() {
    if (ending === 'loaf' && cat.pose === 'loaf') {   // (after the pop has switched the pose)
      const m = cat.medal()
      return { pos: new THREE.Vector3(m.x, m.y, 0.12), scale: (m.r * 1.5) / 0.32 }
    }
    return { pos: FLOOR_COIN.clone(), scale: 0.85 }
  }
  function dropCoin(t, from, to) {             // fall from the sky, bounce, settle where it rests
    const r = restAt()
    const fall = seg(t, from, to)
    coin.position.x = lerp(r.pos.x, r.pos.x, 1)
    coin.position.z = r.pos.z
    coin.position.y = lerp(5.5, r.pos.y, bounce(fall))
    coin.scale.setScalar(lerp(coin.scale.x || 1, r.scale, Math.min(1, fall * 2)))
    coin.userData.spin.rotation.y = (1 - easeOut(fall)) * 14
    return fall
  }

  // the first badge
  function intro(t) {
    const W = START_X()
    // walks in (its own walking drawing), bobbing
    const walkP = seg(t, 0, 1.5)
    if (t < 1.5) { cat.setPose('walk'); cat.setWalk(1); cat.root.position.x = lerp(W, 0, easeOut(walkP)) }
    else { cat.setWalk(0); cat.root.position.x = 0 }
    // pops into sitting, looks up: surprised as the coin falls
    if (t >= 1.5) once('sit', () => cat.pop('sit'))
    // faces from the faces sheet, by time
    cat.setFace(t < 1.75 ? 'open' : t < 2.62 ? 'surprised' : ending === 'loaf' ? (t < 3.0 ? 'happy' : t < 3.9 ? 'smile' : 'open') : t < 5.6 ? 'happy' : 'open')
    cat.look(0, 0)
    const fall = t >= 1.8 ? dropCoin(t, 1.8, 2.7) : 0
    if (t < 1.8) coin.position.y = 6
    if (fall > 0.36) once('land', () => {
      burst(new THREE.Vector3(coin.position.x, 0.3, coin.position.z)); startPetals(coin.userData.tier)
      cat.hop(1.6)
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light')
    })
    // the ending
    if (ending === 'loaf') {
      if (t >= 3.0) once('loaf', () => { cat.pop('loaf'); burst(new THREE.Vector3(0, 0.4, 0.3), 1.2) })
      if (t >= 3.0) { const r = restAt(); coin.position.lerp(r.pos, 0.25); coin.scale.setScalar(lerp(coin.scale.x, r.scale, 0.25)) }
      if (t >= 3.5) once('heart', heart)
    } else {
      if (t >= 3.0) once('jump', () => { cat.pop('jump'); cat.hop(2.6) })
      if (t >= 3.55) once('jump2', () => cat.hop(2.2))
      if (t >= 4.2) once('wave', () => cat.pop('wave'))
      cat.setWave(t >= 4.3 && t < 5.6 ? 1 : 0)
    }
    rays.material.opacity = 0.75 * ease(seg(t, 2.4, 3.2))
    if (t > 2.9) once('card', () => { cardSent = true; onCard?.() })
    if (t > (ending === 'loaf' ? 4.2 : 5.8)) { mode = 'idle'; cat.setWave(0) }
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
    cat.setFace(t < 0.35 ? 'open' : t < 1.05 ? 'surprised' : t < 2.2 ? 'happy' : 'open')
    if (t > 0.3) dropCoin(t, 0.3, 1.2)
    else coin.position.y = 6
    if (coin.position.y < 1 && t > 0.6) once('land', () => { burst(new THREE.Vector3(coin.position.x, 0.3, coin.position.z)); cat.hop(1.4); heart() })
    // gold/pink after a loaf: up and wave; bronze/silver after waving: lie down
    if (ending === 'sit' && cat.pose === 'loaf') once('up', () => cat.pop('wave'))
    if (ending === 'loaf' && cat.pose !== 'loaf' && t > 1.3) once('down', () => cat.pop('loaf'))
    cat.setWave(ending === 'sit' && t > 1.2 && t < 2.6 ? 1 : 0)
    if (t > 0.9) once('card', () => { cardSent = true; onCard?.() })
    if (t > 2.8) mode = 'idle'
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
    const c = cat.root.position.clone(); c.y = cat.size().h * 0.75
    const h = c.project(camera)
    cat.look((ndc.x - h.x) * 1.6, (ndc.y - h.y) * 1.6)
  }
  function onTap(e) {
    if (mode === 'intro' || mode === 'next') { skip(); return true }
    if (!cat) return false
    toNdc(e); ray.setFromCamera(ndc, camera)
    if (coin && ray.intersectObject(coin, true).length) { coin.userData.extra = 1; return true }
    if (cat.hit(ray)) {
      cat.purr(); cat.hop(1.2); heart(); heart()
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('soft')
      return true
    }
    return false
  }
  gl.domElement.addEventListener('pointermove', onMove)

  // ── frame loop ──
  let raf = 0, last = performance.now(), frozen = null
  function step(dt) {
    now += dt
    const t = now - t0
    if (cat && coin) {
      if (mode === 'intro') intro(t)
      else if (mode === 'next') next(t)
      else if (coin.userData.extra) {                  // a tapped coin spins once
        coin.userData.extraA = (coin.userData.extraA || 0) + dt * 9
        coin.userData.spin.rotation.y = coin.userData.extraA
        if (coin.userData.extraA >= Math.PI * 2) { coin.userData.extra = 0; coin.userData.extraA = 0; coin.userData.spin.rotation.y = 0 }
      }
      if (mode === 'idle') coin.userData.spin.rotation.z = Math.sin(now * 1.3) * 0.04
    }
    if (cat) {
      cat.update(now, dt, camera)
      const g = cat.size()
      catShadow.position.x = cat.root.position.x
      catShadow.scale.set(g.w * 1.1, 0.6, 1)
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
    gl.render(scene, camera)
  }
  function loop(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000)
    last = ts
    if (frozen == null) step(dt)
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
      cancelAnimationFrame(raf)
      ro.disconnect()
      gl.domElement.removeEventListener('pointermove', onMove)
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => x.dispose?.()) })
      gl.dispose()
      gl.domElement.remove()
    },
  }
}
