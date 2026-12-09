// The app's cat in the three.js scene, animated with its own drawings: frame
// sequences made with Nano Banana (art/cat/seq-*.jpg, cut by tools/cut_cat.py):
// a walk cycle, looking up / left / right / tilting, lying down, waving, jumping
// and a tail swish, plus blink and purr faces. Each frame stands in the scene facing
// the camera; frames of one move share a ground line, so they play like a cartoon.
//
// loadCat() → Promise (the first moments' frames; the rest follow in the background)
// makeSpriteCat() → { root, play(clip), still(frame), setFace, hop, purr, look, update, … }
import * as THREE from 'three'
import SIZES from './cat/sizes.json'

const S = SIZES.strips
const FIRST = ['walk-1', 'walk-2', 'walk-3', 'walk-4', 'walk-5', 'walk-6', 'look-1', 'look-5', 'jump-1', 'smile']
const LATER = ['look-2', 'look-3', 'look-4', 'lie-1', 'lie-2', 'lie-3', 'lie-4', 'wave-1', 'wave-2', 'wave-3', 'wave-4',
  'jump-2', 'jump-3', 'jump-4', 'jump-5', 'tail-1', 'tail-2', 'tail-3', 'purr']
// every frame file, as a hashed asset URL (Vite)
const URLS = import.meta.glob('./cat/{walk,look,lie,wave,jump,tail}-[0-9].webp', { eager: true, query: '?url', import: 'default' })
URLS['./cat/smile.webp'] = new URL('./cat/smile.webp', import.meta.url).href
URLS['./cat/purr.webp'] = new URL('./cat/purr.webp', import.meta.url).href

const T = {}                                    // loaded textures by name
const loader = new THREE.TextureLoader()
const fetchOne = name => loader.loadAsync(URLS[`./cat/${name}.webp`]).then(t => {
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  T[name] = t
})
let first = null
export function loadCat() {
  if (!first) {
    first = Promise.all(FIRST.map(fetchOne))
    first.then(() => Promise.all(LATER.map(n => fetchOne(n).catch(() => {})))).catch(() => {})   // the rest, quietly
    first.catch(() => { first = null })
  }
  return first.then(() => T)
}

// the moves: frames, frames per second (or a time per frame), and whether they repeat
export const CLIPS = {
  walk:  { frames: ['walk-1', 'walk-2', 'walk-3', 'walk-4', 'walk-5', 'walk-6'], fps: 10, loop: true },
  lie:   { frames: ['lie-1', 'lie-2', 'lie-3', 'lie-4'], fps: 7 },
  rise:  { frames: ['lie-4', 'lie-3', 'lie-2', 'lie-1', 'look-5'], fps: 8 },
  wave:  { frames: ['wave-1', 'wave-2', 'wave-3', 'wave-4', 'wave-3', 'wave-2'], fps: 8, loop: true },
  jump:  { frames: ['jump-1', 'jump-2', 'jump-3', 'jump-4', 'jump-5', 'look-5'], times: [0.16, 0.14, 0.34, 0.14, 0.24, 0.1] },
  tail:  { frames: ['tail-1', 'tail-2', 'tail-3', 'tail-2', 'tail-1', 'look-5'], fps: 6 },
}

// the sheets draw every move at one scale: a sitting cat (about 664 px there) is this tall
const U = 1.5 / S.look.frames[4].fig

const info = name => { const [strip, i] = name.split('-'); return { f: S[strip].frames[Number(i) - 1], st: S[strip] } }

function plane() {
  const geo = new THREE.PlaneGeometry(1, 1)
  geo.translate(0, 0.5, 0)                       // origin at the bottom middle
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, alphaTest: 0.02 }))
}

export function makeSpriteCat() {
  const root = new THREE.Group()                 // on the floor; the scene moves it
  const bill = new THREE.Group()                 // turned to face the camera
  const squash = new THREE.Group()               // scaled from the feet
  root.add(bill); bill.add(squash)
  const body = plane(), face = plane()
  squash.add(body, face)
  face.visible = false

  let frame = '', clip = null, clipT = 0, clipDone = null, faceKind = 'open', shownFace = ''
  // show one frame: its figure centred on x = 0, feet on the floor
  function show(name) {
    if (!T[name]) return false                   // not loaded yet: keep the current frame
    if (name === frame) return true
    frame = name
    const { f, st } = info(name), k = (st.orig * U) / st.px
    body.material.map = T[name]; body.material.needsUpdate = true
    body.scale.set(f.w * k, st.px * k, 1)
    body.position.x = (f.w / 2 - f.cx) * k
    shownFace = ''
    return true
  }
  // a face from the faces sheet over the frame's own (only frames that have a fit)
  function paintFace(kind) {
    if (!frame) return
    const { f, st } = info(frame), k = (st.orig * U) / st.px
    if (!f.face || kind === 'open' || !T[kind]) { face.visible = false; shownFace = ''; return }
    if (kind === shownFace) return
    shownFace = kind
    const sm = SIZES.smile, kk = SIZES[kind]
    const h = sm.h * f.face.s * (kk.orig / sm.orig), w = h * kk.w / kk.h
    const bottom = f.face.y + sm.h * f.face.s, centre = f.face.x + sm.w * f.face.s / 2
    face.material.map = T[kind]; face.material.needsUpdate = true
    face.scale.set(w * k, h * k, 1)
    face.position.set(body.position.x + (centre - f.w / 2) * k, (st.px - bottom) * k, 0.003)
    face.visible = true
  }

  // animation state
  let hop = 0, hopV = 0, squashK = 0, purr = 0, walk = 0, blinkAt = 2.5, blink = false
  const look = new THREE.Vector2()
  return {
    root,
    get frame() { return frame },
    get busy() { return !!clip },
    get lookAt() { return look },
    // play a move once (or looping); onDone when it ends
    play(name, onDone) {
      clip = CLIPS[name]; clipT = 0; clipDone = onDone || null
      show(clip.frames[0])
    },
    still(name) { clip = null; clipDone = null; show(name) },
    setFace(kind) { faceKind = kind },
    setWalk(v) { walk = v },
    look(x, y) { look.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1)) },
    purr() { purr = 1 },
    hop(v = 2.2) { hopV = v; squashK = -0.16 },
    squash(k = -0.25) { squashK = k },
    hit(ray) { return ray.intersectObject(body).length > 0 },
    height() { return frame ? info(frame).st.orig * U : 1.5 },
    width() { if (!frame) return 1; const { f, st } = info(frame); return f.w * (st.orig * U) / st.px },
    update(t, dt, camera) {
      bill.quaternion.copy(camera.quaternion)
      // the current move: advance its frames
      if (clip) {
        clipT += dt
        let i
        if (clip.times) {
          let acc = 0; i = clip.frames.length
          for (let j = 0; j < clip.times.length; j++) { acc += clip.times[j]; if (clipT < acc) { i = j; break } }
        } else i = Math.floor(clipT * clip.fps)
        if (i >= clip.frames.length) {
          if (clip.loop) { clipT = 0; i = 0 } else {
            show(clip.frames[clip.frames.length - 1])
            const done = clipDone; clip = null; clipDone = null; done?.()
          }
        }
        if (clip) show(clip.frames[i])
      }
      // hop with gravity; squash springs back
      if (hopV || hop > 0) { hopV -= dt * 9; hop = Math.max(0, hop + hopV * dt); if (hop === 0 && hopV < 0) { hopV = 0; squashK = -0.14 } }
      squashK += (0 - squashK) * Math.min(1, dt * 12)
      const breathe = clip ? 0 : Math.sin(t * 2.4) * 0.01
      squash.position.y = hop + Math.abs(Math.sin(t * 10.5)) * 0.03 * walk
      squash.scale.set(1 - squashK * 0.6 - breathe * 0.4, 1 + squashK + breathe, 1)
      squash.rotation.z = Math.sin(t * 16) * 0.025 * purr
      purr = Math.max(0, purr - dt * 0.6)
      // blinking and purring faces on the sitting and lying frames
      if (t > blinkAt) { blink = true; if (t > blinkAt + 0.15) { blink = false; blinkAt = t + 2.4 + Math.random() * 3 } }
      paintFace(purr > 0.3 ? 'purr' : blink && faceKind === 'open' ? 'smile' : faceKind)
    },
  }
}
