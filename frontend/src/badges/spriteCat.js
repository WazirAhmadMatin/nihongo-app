// The app's cat in the three.js scene, drawn with its own artwork: the poses and
// faces from the character sheets (art/cat, cut out by tools/cut_cat.py). Each pose
// is a picture standing in the scene, facing the camera. Sitting, lying and waving
// are split into body + head, so the head can tilt toward your finger and change
// expression (the faces sheet), blink and purr. Poses change with a small hop.
//
// loadCat() → Promise<textures>;  makeSpriteCat(textures) → { root, setPose, setFace, … }
import * as THREE from 'three'
import SIZES from './cat/sizes.json'

// only what the scene uses (more drawings are in art/cat and cat/: sleep, sad, sleepy, views…)
const FILES = ['walk', 'jump', 'sit-body', 'sit-head', 'loaf-body', 'loaf-head', 'wave-body', 'wave-head',
  'happy', 'smile', 'surprised', 'purr']
// Vite turns each into a hashed asset URL
const URLS = {
  walk: new URL('./cat/walk.webp', import.meta.url).href,
  jump: new URL('./cat/jump.webp', import.meta.url).href,
  'sit-body': new URL('./cat/sit-body.webp', import.meta.url).href,
  'sit-head': new URL('./cat/sit-head.webp', import.meta.url).href,
  'loaf-body': new URL('./cat/loaf-body.webp', import.meta.url).href,
  'loaf-head': new URL('./cat/loaf-head.webp', import.meta.url).href,
  'wave-body': new URL('./cat/wave-body.webp', import.meta.url).href,
  'wave-head': new URL('./cat/wave-head.webp', import.meta.url).href,
  happy: new URL('./cat/happy.webp', import.meta.url).href,
  smile: new URL('./cat/smile.webp', import.meta.url).href,
  surprised: new URL('./cat/surprised.webp', import.meta.url).href,
  purr: new URL('./cat/purr.webp', import.meta.url).href,
}

let loading = null
export function loadCat() {
  if (loading) return loading
  const loader = new THREE.TextureLoader()
  loading = Promise.all(FILES.map(f => loader.loadAsync(URLS[f]).then(t => {
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return [f, t]
  }))).then(Object.fromEntries)
  loading.catch(() => { loading = null })
  return loading
}

// the sheets draw every pose at one scale: a sitting cat (675 px there) is this tall
const U = 1.5 / SIZES.sit.orig
const PX = 520                                 // every cut-out is 520 px tall

function plane(tex, w, h) {
  const geo = new THREE.PlaneGeometry(w, h)
  geo.translate(0, h / 2, 0)                   // origin at the bottom middle
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, alphaTest: 0.02 }))
}

export function makeSpriteCat(T) {
  const root = new THREE.Group()               // on the floor; the scene moves it
  const bill = new THREE.Group()               // turned to face the camera
  const squash = new THREE.Group()             // scaled from the feet
  root.add(bill); bill.add(squash)
  let body = null, neck = null, head = null, pose = '', face = 'open', shownFace = '', g = null

  // build the pictures for a pose
  function setPose(name) {
    if (name === pose) return
    pose = name
    squash.clear()
    const m = SIZES[name], k = (m.orig * U) / PX
    g = { k, w: m.w * k, h: PX * k, m }
    const split = !!m.head && T[`${name}-body`]
    body = plane(T[split ? `${name}-body` : name], g.w, g.h)
    squash.add(body)
    neck = head = null
    if (split) {
      const hd = m.head
      // the head pivots at its chin, a little above the collar
      neck = new THREE.Group()
      neck.position.set((hd.x + hd.w / 2 - m.w / 2) * k, (PX - (hd.y + hd.h * 0.86)) * k, 0.002)
      squash.add(neck)
      g.headW = hd.w * k; g.headH = hd.h * k
      shownFace = ''
      paintFace()
    }
  }
  // a face from the faces sheet, placed where the pose's own head is (bottom and centre aligned)
  function paintFace() {
    if (!neck) return
    const kind = face === 'open' || !T[face] ? `${pose}-head` : face
    if (kind === shownFace) return
    shownFace = kind
    if (head) { neck.remove(head); head.geometry.dispose(); head.material.dispose() }
    let w = g.headW, h = g.headH
    if (kind !== `${pose}-head`) {
      h = g.headH * SIZES[kind].orig / SIZES.smile.orig
      w = h * SIZES[kind].w / SIZES[kind].h
    }
    head = plane(T[kind], w, h)
    head.position.y = -g.headH * 0.14              // its bottom lines up with the pose's collar
    neck.add(head)
  }

  // animation state
  let hop = 0, hopV = 0, squashK = 0, tilt = 0, purr = 0, wave = 0, walk = 0, blinkAt = 2, blink = false
  let popTo = null, popIn = 0
  const look = new THREE.Vector2(), lookNow = new THREE.Vector2()
  const api = {
    root, get pose() { return pose }, size: () => g,
    setPose, setFace(k) { face = k },
    setWalk(v) { walk = v }, setWave(v) { wave = v },
    look(x, y) { look.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1)) },
    purr() { purr = 1 },
    // a little hop, with squash on take-off and landing
    hop(v = 2.2) { hopV = v; squashK = -0.18 },
    // change pose in the middle of a quick squash ("pop")
    pop(name) { squashK = -0.3; popTo = name; popIn = 0.09 },
    hit(ray) { return ray.intersectObject(squash, true).length > 0 },
    update(t, dt, camera) {
      bill.quaternion.copy(camera.quaternion)
      if (popTo) { popIn -= dt; if (popIn <= 0) { setPose(popTo); popTo = null; squashK = 0.22 } }
      // hop: simple gravity
      if (hopV || hop > 0) { hopV -= dt * 9; hop = Math.max(0, hop + hopV * dt); if (hop === 0 && hopV < 0) { hopV = 0; squashK = -0.16 } }
      // squash springs back to 0
      squashK += (0 - squashK) * Math.min(1, dt * 12)
      const breathe = Math.sin(t * 2.4) * 0.012
      const stepBob = Math.abs(Math.sin(t * 9)) * 0.05 * walk
      squash.position.y = hop + stepBob
      squash.scale.set(1 - squashK * 0.6 - breathe * 0.4, 1 + squashK + breathe, 1)
      // walking wobbles, waving rocks, purring wiggles
      tilt = Math.sin(t * 9) * 0.05 * walk + Math.sin(t * 7) * 0.06 * wave + Math.sin(t * 16) * 0.025 * purr
      squash.rotation.z = tilt
      purr = Math.max(0, purr - dt * 0.6)
      if (neck) {
        lookNow.lerp(look, Math.min(1, dt * 5))
        neck.rotation.z = -lookNow.x * (pose === 'loaf' ? 0.04 : 0.12) + Math.sin(t * 13) * 0.05 * purr
        neck.position.x = (g.m.head.x + g.m.head.w / 2 - g.m.w / 2) * g.k + lookNow.x * 0.02
        // blinking while the eyes are open
        if (t > blinkAt) { blink = true; if (t > blinkAt + 0.14) { blink = false; blinkAt = t + 2.4 + Math.random() * 3 } }
        const want = purr > 0.3 ? 'purr' : blink && face === 'open' ? 'smile' : face
        const keep = face
        face = want; paintFace(); face = keep
      }
    },
    // where the gold medal is drawn in the loaf pose (the badge coin lands there), in root space
    medal() {
      const m = SIZES.loaf, k = (m.orig * U) / PX
      return { x: (m.medal.x - m.w / 2) * k, y: (PX - m.medal.y) * k, r: m.medal.r * k }
    },
  }
  return api
}
