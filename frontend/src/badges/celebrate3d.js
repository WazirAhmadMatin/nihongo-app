// The "new badge" moment in 3D: the cat trots in, the badge coin drops from the sky,
// the cat catches it with its eyes, then lies down with it (or sits up and waves for the
// rarer ones). Petals fall, sparkles burst. Afterwards the cat stays: it breathes,
// blinks, follows your finger, purrs when tapped; the coin spins when tapped.
// More badges in the same moment: the old coin floats away and the next one drops.
//
// createCelebration(container, opts) → { show(badge), skip(), dispose(), at(t) }
//   badge = { svg, tier, ribbon: [light, dark], ending: 'loaf' | 'sit' }
import * as THREE from 'three'
import { makeCat, POSES, toon, part } from './cat3d'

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

export function createCelebration(container, { reduced = false, layout = () => 'portrait', onCard } = {}) {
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

  // stage: a sunburst behind, a soft spot on the floor
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: raysTex('#fff3c4'), transparent: true, depthWrite: false, opacity: 0 }))
  rays.position.set(0, 0.8, -1.6)
  scene.add(rays)
  const spot = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2), new THREE.MeshBasicMaterial({ map: glowTex('rgba(255,255,255,.95)'), transparent: true, depthWrite: false }))
  spot.rotation.x = -Math.PI / 2; spot.position.y = 0.001
  scene.add(spot)
  const shadowMat = new THREE.MeshBasicMaterial({ map: glowTex('rgba(60,40,30,.35)'), transparent: true, depthWrite: false })
  const catShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9), shadowMat)
  catShadow.rotation.x = -Math.PI / 2; catShadow.position.y = 0.003
  scene.add(catShadow)

  const cat = makeCat()
  scene.add(cat.root)

  // petals: one instanced mesh
  const PN = reduced ? 0 : 70
  const petalGeo = new THREE.PlaneGeometry(0.09, 0.13)
  const petals = new THREE.InstancedMesh(petalGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true }), Math.max(PN, 1))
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

  // sparkles when the coin lands
  const SN = 40
  const sparkGeo = new THREE.BufferGeometry()
  sparkGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SN * 3), 3))
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.16, map: glowTex('rgba(255,236,150,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  sparks.visible = false
  scene.add(sparks)
  const sparkV = Array.from({ length: SN }, () => new THREE.Vector3())
  let sparkT = -1
  function burst(at) {
    const pos = sparkGeo.attributes.position
    for (let i = 0; i < SN; i++) {
      pos.setXYZ(i, at.x, at.y, at.z)
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.8 + 0.2
      sparkV[i].set(Math.cos(a) * u * 2.2, Math.sin(a) * u * 2.2 + 1, (Math.random() - 0.5))
    }
    pos.needsUpdate = true
    sparks.visible = true; sparkT = 0
  }

  // hearts when petted
  const hMat = new THREE.SpriteMaterial({ map: heartTex(), transparent: true, depthWrite: false })
  const hearts = []
  function heart() {
    const s = new THREE.Sprite(hMat.clone())
    const h = cat.rig.head.getWorldPosition(new THREE.Vector3())
    s.position.set(h.x + (Math.random() - 0.5) * 0.5, h.y + 0.35, h.z + 0.2)
    s.scale.setScalar(0.22)
    s.userData.t = 0
    scene.add(s); hearts.push(s)
  }

  // ── the timeline ──
  let coin = null, oldCoin = null
  let mode = 'idle'       // 'intro' | 'next' | 'idle'
  let t0 = 0, now = 0, ending = 'loaf', cardSent = false
  const START_X = () => -(visibleWidth() / 2 + 1.2)
  const COIN_AT = new THREE.Vector3(0, 0.33, 0.98)

  function show({ svg, tier = 'gold', ribbon, ending: end = 'loaf' }) {
    if (coin) { oldCoin = coin; oldCoin.userData.leave = now }
    coin = makeCoin({ svg, tier, ribbon })
    coin.position.set(0, 6, COIN_AT.z)
    scene.add(coin)
    ending = end
    rays.material.map = raysTex((METAL[tier] || METAL.gold)[1]); rays.material.needsUpdate = true
    t0 = now
    cardSent = false
    if (mode === 'idle' && cat.root.userData.arrived) { mode = 'next'; startPetals(tier) }
    else { mode = 'intro'; coin.userData.tier = tier }
    if (reduced) skip()
  }
  function skip() {
    if (mode === 'intro') t0 = now - 4.2
    else if (mode === 'next') t0 = now - 1.6
  }
  const pose = (name, k) => { const p = POSES[name]; for (const key in p) cat.pose[key] = lerp(cat.pose[key], p[key], k) }
  const setPose = name => Object.assign(cat.pose, POSES[name])

  // what happens at time t (seconds since show) of the first badge
  function intro(t) {
    const W = START_X()
    const walkP = seg(t, 0, 1.6)
    cat.root.position.x = lerp(W, 0, easeOut(walkP))
    cat.setWalk(walkP < 1 ? 1 - Math.pow(walkP, 4) : 0)
    cat.root.rotation.y = lerp(Math.PI / 2, 0, ease(seg(t, 1.45, 1.95)))
    setPose('stand')
    // the coin falls 1.8 → 2.55, bounces, the cat watches it
    const fall = seg(t, 1.8, 2.7)
    coin.position.y = lerp(5.5, COIN_AT.y, bounce(fall))
    coin.userData.spin.rotation.y = (1 - easeOut(fall)) * 14 + (fall >= 1 ? 0 : 0)
    if (t > 2.75) cat.look(0, 0.35)                        // then up at you
    else if (t > 1.6) cat.look(0, THREE.MathUtils.clamp((coin.position.y - 1.2) / 2.5, -0.6, 1))
    if (fall > 0.36 && sparkT < 0 && !coin.userData.landed) { coin.userData.landed = 1; burst(new THREE.Vector3(0, 0.3, COIN_AT.z)); startPetals(coin.userData.tier); window.Telegram?.WebApp?.HapticFeedback?.impactOccurred?.('light') }
    // the ending 2.7 → 3.5
    const e = ease(seg(t, 2.7, 3.5))
    if (e > 0) { setPose('stand'); pose(ending, e) }
    if (ending === 'sit') {
      cat.setWave(seg(t, 3.4, 3.7) * (1 - seg(t, 5.0, 5.4)))
      coin.position.z = lerp(COIN_AT.z, COIN_AT.z + 0.08, e)
    } else {
      coin.rotation.x = lerp(0, -0.22, e)
      if (t > 3.45 && !coin.userData.hearted) { coin.userData.hearted = 1; heart() }
    }
    // faces from the character sheet
    cat.setFace(t < 1.75 ? 'open' : t < 2.55 ? 'surprised' : t < 3.3 ? 'happy'
      : ending === 'sit' ? (t < 5.2 ? 'happy' : 'open') : t < 3.8 ? 'smile' : 'open')
    rays.material.opacity = 0.75 * ease(seg(t, 2.4, 3.2))
    if (t > 2.9 && !cardSent) { cardSent = true; onCard?.() }
    if (t > (ending === 'sit' ? 5.3 : 3.9)) { mode = 'idle'; cat.root.userData.arrived = true; cat.setWalk(0); cat.setFace('open') }
  }
  // a later badge: the old coin floats up, the new one drops
  function next(t) {
    if (oldCoin) {
      const k = seg(t, 0, 0.7)
      oldCoin.position.y += 0.06 + k * 0.1
      oldCoin.userData.spin.rotation.y += 0.25
      oldCoin.scale.setScalar(1 - k * 0.6)
      if (k >= 1) { scene.remove(oldCoin); oldCoin = null }
    }
    const fall = seg(t, 0.3, 1.2)
    coin.position.y = lerp(5.5, COIN_AT.y, bounce(fall))
    coin.userData.spin.rotation.y = (1 - easeOut(fall)) * 12
    coin.rotation.x = ending === 'loaf' ? -0.22 * ease(seg(t, 1.2, 1.5)) : 0
    cat.look(0, t > 1.4 ? 0.35 : THREE.MathUtils.clamp((coin.position.y - 1.2) / 2.5, -0.6, 1))
    if (fall > 0.36 && !coin.userData.landed) { coin.userData.landed = 1; burst(new THREE.Vector3(0, 0.3, COIN_AT.z)); cat.purr(); heart() }
    // switch pose if this badge ends differently
    pose(ending, ease(seg(t, 0.2, 0.9)))
    if (ending === 'sit') cat.setWave(seg(t, 1.2, 1.5) * (1 - seg(t, 2.6, 3)))
    else cat.setWave(0)
    cat.setFace(t < 0.35 ? 'open' : t < 1.05 ? 'surprised' : t < (ending === 'sit' ? 2.8 : 1.6) ? 'happy' : 'open')
    if (t > 0.9 && !cardSent) { cardSent = true; onCard?.() }
    if (t > 1.6 && (ending !== 'sit' || t > 3)) mode = 'idle'
  }

  // ── camera framing: the cat sits in the part of the screen the card leaves free ──
  let W = 1, Hh = 1
  function visibleWidth() { return 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect }
  function resize() {
    W = container.clientWidth || 1; Hh = container.clientHeight || 1
    gl.setSize(W, Hh, false)
    camera.aspect = W / Hh
    const side = layout() === 'side'                 // landscape: card on the right
    const fx = side ? 0.5 : 1, fy = side ? 1 : 0.46
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const d = Math.max(2.6 / (2 * tan * fy), 2.9 / (2 * tan * camera.aspect * fx), 6)
    camera.position.set(0, d * 0.32, d)
    camera.lookAt(0, 0.55, 0.3)
    camera.setViewOffset(W, Hh, side ? W * 0.24 : 0, side ? 0 : Hh * 0.22, W, Hh)
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(container)

  // ── touch: the head follows, tapping pets the cat or spins the coin ──
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  function toNdc(e) {
    const r = gl.domElement.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
  }
  function onMove(e) {
    if (mode !== 'idle') return
    toNdc(e)
    const h = cat.rig.head.getWorldPosition(new THREE.Vector3()).project(camera)
    cat.look((ndc.x - h.x) * 1.4, (ndc.y - h.y) * 1.4)
  }
  function onTap(e) {
    if (mode !== 'idle') { skip(); return true }
    toNdc(e); ray.setFromCamera(ndc, camera)
    if (coin && ray.intersectObject(coin, true).length) { coin.userData.extra = 1; return true }
    if (ray.intersectObject(cat.root, true).length) {
      cat.purr(); heart(); heart()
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
    if (coin) {
      if (mode === 'intro') intro(t)
      else if (mode === 'next') next(t)
      else if (coin.userData.extra) {                  // a tapped coin spins once
        coin.userData.extraA = (coin.userData.extraA || 0) + dt * 9
        coin.userData.spin.rotation.y = coin.userData.extraA
        if (coin.userData.extraA >= Math.PI * 2) { coin.userData.extra = 0; coin.userData.extraA = 0; coin.userData.spin.rotation.y = 0 }
      }
      if (mode === 'idle') { coin.userData.spin.rotation.z = Math.sin(now * 1.3) * 0.04; cat.setWalk(0) }
    } else {
      cat.root.position.x = START_X()
    }
    cat.update(now, dt)
    catShadow.position.x = cat.root.position.x
    catShadow.position.z = cat.pose.pitch ? -0.1 : 0
    rays.rotation.z += dt * 0.15
    // petals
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
    // sparkles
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
    // hearts float up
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
    // for tests: jump to time t of the intro and stop the clock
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
      scene.traverse(o => { o.geometry?.dispose?.(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose?.(); x.dispose?.() }) })
      gl.dispose()
      gl.domElement.remove()
    },
  }
}
