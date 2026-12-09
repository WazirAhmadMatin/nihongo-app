// The app's cat in 3D, after its character sheet: a chibi apricot tabby with a big
// round head, cream muzzle and belly, red collar with a gold bell, striped tail with
// a cream tip. Built from three.js shapes (no model files); the face and the stripes
// are painted onto canvas textures, so it looks like the drawings. The face switches
// between expressions (open, happy, smile, surprised, purr, sad, sleepy).
//
// makeCat() → { root, rig, pose, setWalk, setWave, setFace, setEyes, purr, look, update }
import * as THREE from 'three'

export const CAT_COLORS = {
  fur: '#f9bf7a', stripe: '#e39a5c', cream: '#fdeed0', line: '#73422c', blush: '#f59a92',
  earIn: '#f7a8a2', nose: '#ef8f88', eye: '#4a2c1c', iris: '#8a5530', rim: '#e0b46a',
  collar: '#dc4a4a', bell: '#f3c24f', bellDark: '#c98f22', pad: '#f6a3a6',
}
const C = CAT_COLORS

// flat, gentle light: two tones, like the drawings
let gradient
function toonGradient() {
  if (gradient) return gradient
  const data = new Uint8Array([214, 214, 214, 255, 255, 255, 255, 255])
  gradient = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat)
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  return gradient
}
export function toon(color, map) {
  return new THREE.MeshToonMaterial({ color: map ? '#ffffff' : color, map: map || null, gradientMap: toonGradient() })
}
const lineMat = () => new THREE.MeshBasicMaterial({ color: C.line, side: THREE.BackSide })

// a mesh with a dark-brown outline (an inflated copy drawn inside-out)
export function part(geo, mat, { outline = 0.03, parent, pos, scale, rot } = {}) {
  const m = new THREE.Mesh(geo, mat)
  if (outline) {
    const o = new THREE.Mesh(geo, lineMat())
    o.scale.setScalar(1 + outline * 2)
    m.add(o)
  }
  if (pos) m.position.set(...pos)
  if (scale) m.scale.set(...scale)
  if (rot) m.rotation.set(...rot)
  if (parent) parent.add(m)
  return m
}
const sphere = (r, w = 32, h = 24) => new THREE.SphereGeometry(r, w, h)

function canvas(w, h, draw) {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  draw(cv.getContext('2d'), w, h)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

// a tapered stripe (thick in the middle, pointed ends)
function stripe(g, x1, y1, x2, y2, w) {
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = -dy / len * w / 2, ny = dx / len * w / 2
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
  g.beginPath(); g.moveTo(x1, y1)
  g.quadraticCurveTo(mx + nx, my + ny, x2, y2); g.quadraticCurveTo(mx - nx, my - ny, x1, y1)
  g.fill()
}

// ── the head texture (equirectangular): the face sits at u = 0.25, v = 0.5 ──
// The head is squashed sideways by SX, so shapes are drawn narrower to come out round.
const HW = 1024, HH = 512, FX = HW * 0.25, FY = HH * 0.5, SX = 1.14
const EYE_DX = 100, EYE_Y = FY + 4

function drawEye(g, x, y, kind) {
  g.save(); g.translate(x, y); g.scale(1 / SX, 1)
  g.strokeStyle = C.line; g.lineCap = 'round'; g.lineJoin = 'round'
  if (kind === 'open' || kind === 'surprised' || kind === 'sad') {
    const r = kind === 'surprised' ? 50 : 47
    if (kind === 'surprised') { g.fillStyle = '#fff6df'; g.beginPath(); g.ellipse(0, 0, r + 10, r + 12, 0, 0, Math.PI * 2); g.fill(); g.lineWidth = 4; g.stroke() }
    g.fillStyle = C.rim; g.beginPath(); g.ellipse(0, 0, r, r * 1.06, 0, 0, Math.PI * 2); g.fill()
    const grd = g.createRadialGradient(0, -6, 4, 0, 4, r)
    grd.addColorStop(0, '#6e4226'); grd.addColorStop(0.75, C.eye); grd.addColorStop(1, '#2e1a10')
    g.fillStyle = grd; g.beginPath(); g.ellipse(0, kind === 'surprised' ? 0 : 3, r * 0.86, r * 0.92, 0, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#fff'
    g.beginPath(); g.ellipse(-r * 0.32, -r * 0.38, r * 0.3, r * 0.3, 0, 0, Math.PI * 2); g.fill()
    g.beginPath(); g.ellipse(r * 0.32, r * 0.35, r * 0.12, r * 0.12, 0, 0, Math.PI * 2); g.fill()
    g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, r, r * 1.06, 0, 0, Math.PI * 2); g.stroke()
    if (kind === 'sad') {                       // worried brows and a tear
      g.lineWidth = 6; g.beginPath(); g.moveTo(-30, -62); g.quadraticCurveTo(0, -76, 30, -58); g.stroke()
      g.fillStyle = '#9ad3f0'; g.beginPath(); g.ellipse(22, 46, 10, 15, 0, 0, Math.PI * 2); g.fill()
    }
  } else if (kind === 'sleepy') {             // half-closed
    g.fillStyle = C.eye; g.beginPath(); g.ellipse(0, 6, 42, 24, 0, 0, Math.PI); g.fill()
    g.lineWidth = 8; g.beginPath(); g.moveTo(-46, 4); g.lineTo(46, 4); g.stroke()
  } else {                                    // closed and smiling: ^ ^
    g.lineWidth = 10; g.beginPath(); g.arc(0, 16, 36, Math.PI * 1.15, Math.PI * 1.85); g.stroke()
  }
  g.restore()
}

function drawMouth(g, kind) {
  g.save(); g.translate(FX, FY + 74); g.scale(1 / SX, 1)
  g.strokeStyle = C.line; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'
  // nose: a small rounded triangle
  g.fillStyle = C.nose; g.beginPath(); g.moveTo(-14, -30); g.quadraticCurveTo(0, -36, 14, -30); g.quadraticCurveTo(4, -14, 0, -13); g.quadraticCurveTo(-4, -14, -14, -30); g.fill()
  g.lineWidth = 3.5; g.stroke(); g.lineWidth = 6
  if (kind === 'surprised') {
    g.fillStyle = '#e8737a'; g.beginPath(); g.ellipse(0, 12, 12, 16, 0, 0, Math.PI * 2); g.fill(); g.stroke()
  } else if (kind === 'happy') {               // open smile with a tongue
    g.fillStyle = '#e8737a'; g.beginPath(); g.moveTo(-26, -4); g.quadraticCurveTo(0, 40, 26, -4); g.closePath(); g.fill(); g.stroke()
    g.fillStyle = '#ffa3a8'; g.beginPath(); g.ellipse(0, 16, 11, 7, 0, 0, Math.PI * 2); g.fill()
  } else if (kind === 'sad') {
    g.beginPath(); g.moveTo(-14, 16); g.quadraticCurveTo(0, 2, 14, 16); g.stroke()
  } else if (kind === 'sleepy') {
    g.fillStyle = '#e8737a'; g.beginPath(); g.ellipse(0, 10, 10, 8, 0, 0, Math.PI * 2); g.fill(); g.stroke()
  } else {                                     // ω
    g.beginPath(); g.moveTo(0, -12); g.lineTo(0, -4)
    g.moveTo(-26, -6); g.quadraticCurveTo(-13, 14, 0, -4); g.quadraticCurveTo(13, 14, 26, -6); g.stroke()
  }
  g.restore()
}

const FACES = {}
function faceTexture(kind) {
  if (FACES[kind]) return FACES[kind]
  const eyes = { open: 'open', smile: 'shut', happy: 'shut', purr: 'shut', surprised: 'surprised', sad: 'sad', sleepy: 'sleepy', blink: 'shut' }[kind] || 'open'
  const mouth = { happy: 'happy', surprised: 'surprised', sad: 'sad', sleepy: 'sleepy' }[kind] || 'w'
  FACES[kind] = canvas(HW, HH, g => {
    g.fillStyle = C.fur; g.fillRect(0, 0, HW, HH)
    // cream lower face: from cheek to cheek, rising to a soft point under the nose
    g.fillStyle = C.cream
    g.beginPath()
    g.moveTo(FX - 250, FY + 72)
    g.bezierCurveTo(FX - 170, FY + 40, FX - 90, FY + 62, FX - 34, FY + 26)
    g.quadraticCurveTo(FX, FY + 4, FX + 34, FY + 26)
    g.bezierCurveTo(FX + 90, FY + 62, FX + 170, FY + 40, FX + 250, FY + 72)
    g.lineTo(FX + 250, HH); g.lineTo(FX - 250, HH); g.closePath(); g.fill()
    // forehead stripes running back over the head
    g.fillStyle = C.stripe
    stripe(g, FX, 40, FX, FY - 78, 30); stripe(g, FX - 52, 60, FX - 40, FY - 92, 22); stripe(g, FX + 52, 60, FX + 40, FY - 92, 22)
    for (const s of [-1, 1]) stripe(g, FX + s * 240, 30, FX + s * 150, 120, 20)          // on the top/back
    // cheek stripes on the sides
    for (const s of [-1, 1]) { stripe(g, FX + s * 250, FY - 8, FX + s * 168, FY - 2, 22); stripe(g, FX + s * 250, FY + 30, FX + s * 175, FY + 30, 18) }
    // little cream "eyebrows"
    g.fillStyle = '#fde3bf'
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(FX + s * 86, FY - 80, 16, 10, 0, 0, Math.PI * 2); g.fill() }
    // blush with three small lines
    for (const s of [-1, 1]) {
      const bx = FX + s * 150, by = FY + 58
      const grd = g.createRadialGradient(bx, by, 2, bx, by, 34)
      grd.addColorStop(0, 'rgba(245,154,146,.85)'); grd.addColorStop(1, 'rgba(245,154,146,0)')
      g.fillStyle = grd; g.beginPath(); g.ellipse(bx, by, 36, 24, 0, 0, Math.PI * 2); g.fill()
      g.strokeStyle = 'rgba(214,92,92,.7)'; g.lineWidth = 3
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(bx + i * 9 - 3, by + 5); g.lineTo(bx + i * 9 + 3, by - 5); g.stroke() }
    }
    for (const s of [-1, 1]) drawEye(g, FX + s * EYE_DX, EYE_Y, eyes)
    drawMouth(g, mouth)
    // the back of the head: three stripes, as on the back view
    g.fillStyle = C.stripe
    for (const dx of [-46, 0, 46]) stripe(g, HW * 0.75 + dx, 30, HW * 0.75 + dx * 0.8, 170, dx ? 22 : 30)
  })
  return FACES[kind]
}

// body texture: the sphere is turned so v runs chest (0) → rump (1) and u = 0.25 is the belly
function bodyTexture() {
  return canvas(512, 512, (g, w, h) => {
    g.fillStyle = C.fur; g.fillRect(0, 0, w, h)
    g.fillStyle = C.cream
    g.beginPath(); g.ellipse(w * 0.25, h * 0.42, w * 0.13, h * 0.5, 0, 0, Math.PI * 2); g.fill()     // belly
    g.beginPath(); g.ellipse(w * 0.25, 0, w * 0.2, h * 0.24, 0, 0, Math.PI * 2); g.fill()           // chest
    g.fillStyle = C.stripe
    for (const v of [0.3, 0.44, 0.58, 0.72, 0.85]) {
      stripe(g, w * 0.53, h * v, w * 0.97, h * (v + 0.01), 26)
      stripe(g, w * 0.03, h * (v + 0.01), w * 0.12, h * v, 16)                                       // wraps round the side
    }
  })
}
// legs: stripes round the top half
function legTexture() {
  return canvas(256, 256, (g, w, h) => {
    g.fillStyle = C.fur; g.fillRect(0, 0, w, h)
    g.fillStyle = C.stripe
    for (const v of [0.38, 0.55]) stripe(g, w * 0.55, h * v, w * 0.98, h * v, 18)
  })
}

// poses: body height and pitch, leg angles, head tilt, tail lift
export const POSES = {
  stand: { y: 0.56, pitch: 0,     front: 0,    back: 0,    head: 0,     tail: 1.1,  curl: 0 },
  loaf:  { y: 0.34, pitch: 0,     front: -1.5, back: 1.5,  head: -0.12, tail: -0.1, curl: 1.3 },
  sit:   { y: 0.46, pitch: -0.42, front: 0.42, back: -0.9, head: 0,     tail: -0.35, curl: 1.35 },
  crouch:{ y: 0.44, pitch: 0.06,  front: 0.1,  back: 0.15, head: -0.05, tail: 0.3,  curl: 0 },
}

// a rounded triangle, given some thickness
function earGeo(w, h, depth) {
  const s = new THREE.Shape()
  s.moveTo(-w, 0)
  s.quadraticCurveTo(-w * 0.9, h * 0.55, -w * 0.25, h * 0.92)
  s.quadraticCurveTo(0, h * 1.08, w * 0.25, h * 0.92)
  s.quadraticCurveTo(w * 0.9, h * 0.55, w, 0)
  s.quadraticCurveTo(0, -h * 0.1, -w, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: 0.02, bevelSegments: 3, curveSegments: 12 })
  g.center()
  g.translate(0, h * 0.45, 0)
  return g
}

export function makeCat() {
  const fur = toon(C.fur), cream = toon(C.cream), earIn = toon(C.earIn)
  const stripeM = toon(C.stripe), pad = new THREE.MeshBasicMaterial({ color: C.pad })
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  // ── body: a bean, chest forward ──
  const bodyGeo = sphere(1, 40, 28)
  bodyGeo.rotateX(Math.PI / 2)
  const torso = part(bodyGeo, toon(null, bodyTexture()), { parent: body, scale: [0.4, 0.37, 0.56] })

  // ── legs ──
  const legs = {}
  const legMat = toon(null, legTexture())
  const leg = (name, x, z, front) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, -0.1, z)
    body.add(pivot)
    part(new THREE.CapsuleGeometry(0.11, 0.2, 6, 14), legMat, { parent: pivot, pos: [0, -0.2, 0] })
    const paw = part(sphere(0.125, 20, 14), cream, { parent: pivot, pos: [0, -0.36, 0.03], scale: [1, 0.72, 1.15] })
    // toe beans under the front paws (they show when it waves)
    if (front) {
      part(sphere(0.045, 12, 8), pad, { parent: paw, pos: [0, -0.1, 0.02], scale: [1.1, 0.4, 1], outline: 0 })
      for (const dx of [-0.05, 0, 0.05]) part(sphere(0.022, 8, 6), pad, { parent: paw, pos: [dx, -0.09, 0.08], scale: [1, 0.4, 1], outline: 0 })
    }
    legs[name] = pivot
  }
  leg('fl', 0.2, 0.33, true); leg('fr', -0.2, 0.33, true)
  leg('bl', 0.21, -0.33, false); leg('br', -0.21, -0.33, false)

  // ── tail: segments, stripes, cream tip ──
  const tail = []
  let link = new THREE.Group()
  link.position.set(0, 0.08, -0.52)
  body.add(link)
  const N = 10
  for (let i = 0; i < N; i++) {
    const r = 0.085 - i * 0.002
    const mat = i >= N - 2 ? cream : i % 3 === 1 ? stripeM : fur
    part(sphere(r, 14, 10), mat, { parent: link, pos: [0, 0, -0.05], scale: [1, 1, 1.45], outline: 0.06 })
    tail.push(link)
    const next = new THREE.Group()
    next.position.set(0, 0, -0.11)
    link.add(next)
    link = next
  }

  // ── neck, collar and head ──
  const neck = new THREE.Group()
  neck.position.set(0, 0.26, 0.4)
  body.add(neck)
  const collar = part(new THREE.TorusGeometry(0.27, 0.05, 10, 40), toon(C.collar), { parent: neck, pos: [0, 0.02, 0], rot: [Math.PI / 2 - 0.2, 0, 0], outline: 0.06 })
  const bell = new THREE.Group()
  bell.position.set(0, -0.05, 0.3)
  neck.add(bell)
  part(sphere(0.075, 20, 14), toon(C.bell), { parent: bell, outline: 0.06 })
  part(new THREE.TorusGeometry(0.074, 0.01, 6, 20), toon(C.bellDark), { parent: bell, rot: [Math.PI / 2, 0, 0], outline: 0 })
  part(new THREE.BoxGeometry(0.012, 0.04, 0.01), new THREE.MeshBasicMaterial({ color: C.line }), { parent: bell, pos: [0, -0.04, 0.07], outline: 0 })
  part(sphere(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: C.line }), { parent: bell, pos: [0, -0.02, 0.074], outline: 0 })

  const head = new THREE.Group()
  head.position.set(0, 0.42, 0.04)
  neck.add(head)
  const faceMat = toon(null, faceTexture('open'))
  const skull = part(sphere(0.5, 48, 32), faceMat, { parent: head, scale: [SX, 0.92, 0.94], outline: 0.025 })
  // ears: rounded triangles with pink inside and a cream tuft
  const ears = []
  for (const s of [-1, 1]) {
    const ear = new THREE.Group()
    ear.position.set(s * 0.33, 0.3, 0.02)
    ear.rotation.set(-0.12, s * 0.42, -s * 0.36)
    head.add(ear)
    part(earGeo(0.2, 0.38, 0.07), fur, { parent: ear, pos: [0, -0.02, -0.035], outline: 0.045 })
    part(earGeo(0.13, 0.27, 0.02), earIn, { parent: ear, pos: [0, 0.03, 0.04], outline: 0 })
    part(sphere(0.05, 10, 8), cream, { parent: ear, pos: [s * 0.07, 0.05, 0.065], scale: [1, 0.75, 0.4], outline: 0 })
    ears.push(ear)
  }
  // whiskers: two thin dark lines each side, reaching past the cheeks
  const whisk = new THREE.MeshBasicMaterial({ color: C.line })
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 4), whisk)
    w.position.set(s * 0.6, -0.04 - i * 0.06, 0.14)
    w.rotation.set(0, s * 0.35, Math.PI / 2 + s * (i ? -0.14 : 0.06))
    head.add(w)
  }

  // ── animation state ──
  const pose = { ...POSES.stand }
  const lookAt = new THREE.Vector2(), lookNow = new THREE.Vector2()
  let walk = 0, wave = 0, purr = 0, blinkAt = 2, blinking = false, face = 'open', shown = ''
  function paint(kind) {
    if (kind === shown) return
    shown = kind
    faceMat.map = faceTexture(kind)
    faceMat.needsUpdate = true
  }

  const rig = { root, body, head, neck, legs, tail, ears, torso, collar, bell, skull }
  return {
    root, rig, pose,
    setWalk(v) { walk = v },
    setWave(v) { wave = v },
    setFace(kind) { face = kind },               // open, smile, happy, surprised, sad, sleepy, purr
    setEyes(open) { face = open ? 'open' : 'smile' },
    purr() { purr = 1 },
    look(x, y) { lookAt.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1)) },
    update(t, dt) {
      purr = Math.max(0, purr - dt * 0.6)
      const breathe = Math.sin(t * 2.2) * 0.012
      body.position.y = pose.y + breathe + Math.abs(Math.sin(t * 9)) * 0.045 * walk
      body.rotation.x = pose.pitch
      neck.rotation.x = -pose.pitch
      torso.scale.y = 0.37 * (1 + breathe * 1.5)
      const sw = Math.sin(t * 9) * 0.55 * walk
      legs.fl.rotation.x = pose.front + sw
      legs.br.rotation.x = pose.back + sw * 0.8
      legs.fr.rotation.x = pose.front - sw - wave * (2.4 + Math.sin(t * 10) * 0.35)
      legs.bl.rotation.x = pose.back - sw * 0.8
      legs.fr.rotation.z = -wave * 0.3
      // the tail curls up like a question mark and sways
      // sitting or lying, it wraps round the side along the floor (curl)
      tail.forEach((s, i) => {
        const c = pose.curl || 0
        s.rotation.x = i === 0 ? pose.tail : (0.16 + 0.04 * walk - (i > 6 ? 0.25 : 0)) * (1 - c * 0.7)
        s.rotation.y = (i === 0 ? c * 1.1 : c * 0.3) + Math.sin(t * (2 + walk * 3) - i * 0.45) * (0.1 + i * 0.012) * (1 + purr) * (1 - c * 0.5)
      })
      bell.rotation.z = Math.sin(t * 9) * 0.3 * walk + Math.sin(t * 14) * 0.15 * purr
      lookNow.lerp(lookAt, Math.min(1, dt * 5))
      head.rotation.y = lookNow.x * 0.55
      head.rotation.x = pose.head - lookNow.y * 0.32 + Math.sin(t * 9) * 0.03 * walk
      head.rotation.z = Math.sin(t * 13) * 0.03 * purr + purr * 0.16
      const tw = Math.max(0, Math.sin(t * 0.9 + 1) - 0.94) * 6
      ears[0].rotation.z = 0.38 + tw * 0.3
      // face: purring > the scene's choice, with blinks while the eyes are open
      if (t > blinkAt) { blinking = true; if (t > blinkAt + 0.13) { blinking = false; blinkAt = t + 2.5 + Math.random() * 3 } }
      let kind = face
      if (purr > 0.3) kind = 'purr'
      else if (blinking && kind === 'open') kind = 'blink'
      paint(kind)
    },
  }
}
