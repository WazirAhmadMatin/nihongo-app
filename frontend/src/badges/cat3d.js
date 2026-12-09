// A toon cat built from three.js shapes (no model files): an orange tabby like the
// app's 2D cat, with outlines, a tail made of segments, and legs on pivots so it can
// walk, sit, lie down, wave and purr.
//
// makeCat() → { root, rig, setPose(pose), setEyes(open), look(x, y), update(t, dt) }
import * as THREE from 'three'

export const CAT_COLORS = {
  fur: '#f2a14a', furDark: '#d9782c', stripe: '#b8561c', cream: '#fff1dc',
  pink: '#ff9fb3', nose: '#f0708e', ink: '#3b2a1e', eye: '#2b211b', white: '#ffffff',
}

// three tones of light, like the 2D drawings
let gradient
function toonGradient() {
  if (gradient) return gradient
  const data = new Uint8Array([140, 140, 140, 255, 205, 205, 205, 255, 255, 255, 255, 255])
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat)
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  return gradient
}

export function toon(color) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() })
}
const inkMat = () => new THREE.MeshBasicMaterial({ color: CAT_COLORS.ink, side: THREE.BackSide })

// a mesh with an ink outline (an inflated copy drawn inside-out)
export function part(geo, mat, { outline = 0.035, parent, pos, scale, rot } = {}) {
  const m = new THREE.Mesh(geo, mat)
  if (outline) {
    const o = new THREE.Mesh(geo, inkMat())
    o.scale.setScalar(1 + outline * 2)
    o.renderOrder = -1
    m.add(o)
  }
  if (pos) m.position.set(...pos)
  if (scale) m.scale.set(...scale)
  if (rot) m.rotation.set(...rot)
  if (parent) parent.add(m)
  return m
}

const sphere = (r, w = 24, h = 18) => new THREE.SphereGeometry(r, w, h)

// poses: how high the body is, its pitch, and the leg angles
export const POSES = {
  stand: { y: 0.62, pitch: 0,     front: 0,     back: 0,    head: 0,    tail: 0.9 },
  loaf:  { y: 0.36, pitch: 0,     front: -1.5,  back: 1.45, head: -0.18, tail: 0.15 },
  sit:   { y: 0.66, pitch: -0.62, front: 0.62,  back: -1.1, head: 0.05, tail: 0.1 },
  crouch:{ y: 0.46, pitch: 0.06,  front: 0.1,   back: 0.15, head: -0.05, tail: 0.25 },
}

export function makeCat() {
  const C = CAT_COLORS
  const fur = toon(C.fur), furDark = toon(C.furDark), stripe = toon(C.stripe), cream = toon(C.cream)
  const pink = toon(C.pink), nose = toon(C.nose)
  const eyeMat = new THREE.MeshBasicMaterial({ color: C.eye })
  const white = new THREE.MeshBasicMaterial({ color: C.white })
  const ink = new THREE.MeshBasicMaterial({ color: C.ink })

  const root = new THREE.Group()            // on the floor; moved and turned by the scene
  const body = new THREE.Group()            // goes up and down, pitches when sitting
  root.add(body)

  // ── body ──
  const torso = part(sphere(1, 32, 24), fur, { parent: body, scale: [0.5, 0.42, 0.78] })
  part(sphere(1), cream, { parent: body, pos: [0, -0.12, 0.42], scale: [0.34, 0.3, 0.36], outline: 0 })
  for (let i = 0; i < 3; i++) {             // stripes across the back, following the body's shape
    const z = -0.12 - i * 0.2, k = Math.sqrt(1 - (z / 0.78) ** 2)
    part(new THREE.TorusGeometry(0.42, 0.03, 8, 24, Math.PI * 0.5), stripe,
      { parent: body, pos: [0, 0, z], rot: [0, 0, Math.PI * 0.25], scale: [1.2 * k, 1.01 * k, 1], outline: 0 })
  }

  // ── legs (pivots at the shoulders and hips) ──
  const legs = {}
  const leg = (name, x, z, mat) => {
    const pivot = new THREE.Group()
    pivot.position.set(x, -0.12, z)
    body.add(pivot)
    part(new THREE.CapsuleGeometry(0.12, 0.26, 6, 12), mat, { parent: pivot, pos: [0, -0.25, 0] })
    part(sphere(0.135), cream, { parent: pivot, pos: [0, -0.44, 0.03], scale: [1, 0.72, 1.15] })
    legs[name] = pivot
    return pivot
  }
  leg('fl', 0.23, 0.46, fur); leg('fr', -0.23, 0.46, fur)
  leg('bl', 0.25, -0.46, furDark); leg('br', -0.25, -0.46, furDark)

  // ── tail: a chain of segments ──
  const tail = []
  let link = new THREE.Group()
  link.position.set(0, 0.12, -0.72)
  body.add(link)
  for (let i = 0; i < 9; i++) {
    const r = 0.1 - i * 0.005
    part(sphere(r, 12, 10), i % 3 === 2 ? stripe : fur, { parent: link, pos: [0, 0, -0.06], scale: [1, 1, 1.5], outline: 0.05 })
    tail.push(link)
    const next = new THREE.Group()
    next.position.set(0, 0, -0.13)
    link.add(next)
    link = next
  }

  // ── head (kept level by the neck when the body pitches) ──
  const neck = new THREE.Group()
  neck.position.set(0, 0.32, 0.62)
  body.add(neck)
  const head = new THREE.Group()
  neck.add(head)
  part(sphere(0.42, 32, 24), fur, { parent: head, scale: [1.12, 0.94, 0.98] })
  part(sphere(1), cream, { parent: head, pos: [0, -0.13, 0.28], scale: [0.26, 0.17, 0.17], outline: 0 })
  part(sphere(0.13), fur, { parent: head, pos: [0.25, -0.12, 0.22], scale: [1.2, 0.9, 1], outline: 0 })
  part(sphere(0.13), fur, { parent: head, pos: [-0.25, -0.12, 0.22], scale: [1.2, 0.9, 1], outline: 0 })
  for (let i = -1; i <= 1; i++) {           // forehead stripes
    part(sphere(1, 10, 8), stripe, { parent: head, pos: [i * 0.09, 0.27, 0.27 - Math.abs(i) * 0.02], scale: [0.03, 0.08, 0.03], rot: [0.5, 0, -i * 0.25], outline: 0 })
  }
  part(sphere(0.045), nose, { parent: head, pos: [0, -0.06, 0.43], scale: [1.3, 0.85, 0.8], outline: 0.06 })
  // mouth: a little ω
  for (const s of [-1, 1]) {
    part(new THREE.TorusGeometry(0.045, 0.011, 6, 12, Math.PI), ink, { parent: head, pos: [s * 0.045, -0.13, 0.41], rot: [0.15, 0, Math.PI], outline: 0 })
  }
  // cheeks
  const blushMat = new THREE.MeshBasicMaterial({ color: C.pink, transparent: true, opacity: 0.55 })
  for (const s of [-1, 1]) part(new THREE.CircleGeometry(0.06, 16), blushMat, { parent: head, pos: [s * 0.27, -0.07, 0.33], rot: [0, s * 0.6, 0], outline: 0 })
  // eyes: open (round, shiny) and closed (happy ^ ^)
  const eyesOpen = new THREE.Group(), eyesShut = new THREE.Group()
  head.add(eyesOpen, eyesShut)
  for (const s of [-1, 1]) {
    const e = part(sphere(0.075, 16, 12), eyeMat, { parent: eyesOpen, pos: [s * 0.16, 0.05, 0.36], scale: [0.9, 1.15, 0.6], outline: 0 })
    part(sphere(0.022, 8, 6), white, { parent: e, pos: [0.025, 0.035, 0.06], outline: 0 })
    part(new THREE.TorusGeometry(0.06, 0.014, 6, 14, Math.PI), ink, { parent: eyesShut, pos: [s * 0.16, 0.03, 0.39], outline: 0 })
  }
  eyesShut.visible = false
  // ears
  const ears = []
  for (const s of [-1, 1]) {
    const ear = new THREE.Group()
    ear.position.set(s * 0.25, 0.3, 0.02)
    ear.rotation.set(-0.15, 0, -s * 0.35)
    head.add(ear)
    part(new THREE.ConeGeometry(0.15, 0.3, 4, 1), fur, { parent: ear, pos: [0, 0.12, 0], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.55] })
    part(new THREE.ConeGeometry(0.09, 0.2, 4, 1), pink, { parent: ear, pos: [0, 0.1, 0.045], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.3], outline: 0 })
    ears.push(ear)
  }
  // whiskers
  const whisk = new THREE.MeshBasicMaterial({ color: C.ink })
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.26, 4), whisk)
    w.position.set(s * 0.36, -0.08 - i * 0.05, 0.28)
    w.rotation.set(0, 0, Math.PI / 2 + s * (i ? -0.12 : 0.08))
    head.add(w)
  }

  // ── animation state ──
  const pose = { ...POSES.stand }
  const lookAt = new THREE.Vector2()          // where the head turns (-1..1)
  const lookNow = new THREE.Vector2()
  let walk = 0, wave = 0, purr = 0, blinkAt = 2, eyesOpenNow = true, forceShut = false

  const rig = { root, body, head, neck, legs, tail, ears, torso }
  return {
    root, rig,
    // pose: any mix of the POSES fields; the scene tweens them
    pose,
    setWalk(v) { walk = v },                   // 0 still … 1 trotting
    setWave(v) { wave = v },                   // raise the right paw and wave
    purr() { purr = 1 },
    setEyes(open) { forceShut = !open },
    look(x, y) { lookAt.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1)) },
    update(t, dt) {
      purr = Math.max(0, purr - dt * 0.7)
      const breathe = Math.sin(t * 2.2) * 0.012
      body.position.y = pose.y + breathe + Math.abs(Math.sin(t * 9)) * 0.05 * walk
      body.rotation.x = pose.pitch
      neck.rotation.x = -pose.pitch
      torso.scale.y = 0.42 * (1 + breathe * 1.4)
      // legs: diagonal pairs swing while walking
      const sw = Math.sin(t * 9) * 0.55 * walk
      legs.fl.rotation.x = pose.front + sw
      legs.br.rotation.x = pose.back + sw * 0.8
      legs.fr.rotation.x = pose.front - sw - wave * (2.3 + Math.sin(t * 10) * 0.35)
      legs.bl.rotation.x = pose.back - sw * 0.8
      legs.fr.rotation.z = -wave * 0.25
      // tail: a wave travelling to the tip
      tail.forEach((s, i) => {
        s.rotation.x = (i === 0 ? pose.tail : 0) + (i === 0 ? 0 : 0.08 * (walk + 0.3))
        s.rotation.y = Math.sin(t * (2 + walk * 3) - i * 0.45) * (0.12 + i * 0.015) * (1 + purr)
      })
      // head follows the finger, tilts while purring
      lookNow.lerp(lookAt, Math.min(1, dt * 5))
      head.rotation.y = lookNow.x * 0.55
      head.rotation.x = pose.head - lookNow.y * 0.35 + Math.sin(t * 9) * 0.03 * walk
      head.rotation.z = Math.sin(t * 14) * 0.03 * purr + purr * 0.18
      // ears twitch now and then
      const tw = Math.max(0, Math.sin(t * 0.9 + 1) - 0.94) * 6
      ears[0].rotation.z = 0.35 + tw * 0.3
      ears[1].rotation.z = -0.35
      // blink
      if (t > blinkAt) { eyesOpenNow = false; if (t > blinkAt + 0.13) { eyesOpenNow = true; blinkAt = t + 2.5 + Math.random() * 3 } }
      const open = eyesOpenNow && !forceShut && purr < 0.35
      eyesOpen.visible = open
      eyesShut.visible = !open
    },
  }
}
