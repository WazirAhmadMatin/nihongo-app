// A 3D badge coin with three.js: polished metal rim in the tier's colour, a back
// with a paw stamp, a rotating sunburst and a burst of sparkles. The front face is
// the live (animated) badge drawing: a DOM element placed in the same 3D scene with
// CSS3DRenderer, so the drawing keeps its own motion while the coin turns.
//
// createMedal(container, opts) → { spin(), dispose() }
import * as THREE from 'three'
import { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { OUTLINES, RIBBON_TAIL, FAMILY_RIBBON, BADGE_FAMILY } from './frames'
import { loadPhoto } from './photos'
import { createMedalLight } from '../fx/medalLight'

const METAL = {
  bronze: { rim: '#d3874a', light: '#f7dcc3' },
  silver: { rim: '#c3ccda', light: '#e7ebf4' },
  gold:   { rim: '#f2b630', light: '#fff0c4' },
  sakura: { rim: '#f27aa8', light: '#ffe0ec' },
  locked: { rim: '#a7adb8', light: '#e4e6ea' },
}
const INK = '#3b2a1e'
const U = 1.25            // frame units → world units (the face circle has radius 0.8 frame units)
const R = U * 1.08        // about how far the frame reaches
const RF = U * 0.8        // face radius
const DEPTH = 0.16        // frame thickness before the bevel
const BEVEL = 0.07
const H = DEPTH / 2 + BEVEL   // front surface of the frame
const LIFT = 0.3          // the coin sits a little high so the ribbons fit below
const ROOM = 1.5          // the picture is this much larger than its box, so the sunburst and the sparkles fade out before its edge
const FACE_PX = 240       // size of the face element before CSS3D scales it

const easeOutCubic = p => 1 - Math.pow(1 - p, 3)
const easeOutBack = p => { const c = 1.9; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2) }

function canvasTexture(size, draw) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  draw(cv.getContext('2d'), size)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

// the back: a teacher's "well done" stamp with a paw
function backTexture(m) {
  return canvasTexture(512, (g, s) => {
    const c = s / 2
    const grd = g.createRadialGradient(c * 0.7, c * 0.6, 10, c, c, c)
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.6, m.light); grd.addColorStop(1, m.rim)
    g.fillStyle = grd; g.fillRect(0, 0, s, s)
    g.strokeStyle = INK; g.lineWidth = 10
    g.beginPath(); g.arc(c, c, c * 0.86, 0, Math.PI * 2); g.stroke()
    g.lineWidth = 4; g.setLineDash([14, 12])
    g.beginPath(); g.arc(c, c, c * 0.74, 0, Math.PI * 2); g.stroke(); g.setLineDash([])
    g.fillStyle = INK
    const pad = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill() }
    pad(c, c + 30, 62, 50)
    pad(c - 70, c - 40, 24, 30); pad(c - 26, c - 82, 24, 30); pad(c + 26, c - 82, 24, 30); pad(c + 70, c - 40, 24, 30)
    g.font = '600 46px "Klee App", "Hiragino Mincho ProN", serif'
    g.textAlign = 'center'
    g.fillText('よくできました', c, c + 150)
  })
}

// a soft sunburst behind the coin
function raysTexture(m) {
  return canvasTexture(512, (g, s) => {
    const c = s / 2
    g.translate(c, c)
    for (let i = 0; i < 16; i++) {
      g.rotate(Math.PI / 8)
      g.beginPath(); g.moveTo(0, 0); g.lineTo(c, -c * 0.12); g.lineTo(c, c * 0.12); g.closePath()
      g.fillStyle = m.light; g.fill()
    }
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.globalCompositeOperation = 'destination-in'
    const fade = g.createRadialGradient(c, c, 0, c, c, c)
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.35, 'rgba(0,0,0,.9)'); fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = fade; g.fillRect(0, 0, s, s)
  })
}

function sparkTexture() {
  return canvasTexture(64, (g, s) => {
    const c = s / 2
    const grd = g.createRadialGradient(c, c, 0, c, c, c)
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.5, 'rgba(255,255,255,1)'); grd.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grd
    g.beginPath(); g.moveTo(c, 0); g.lineTo(c + 6, c - 6); g.lineTo(s, c); g.lineTo(c + 6, c + 6); g.lineTo(c, s)
    g.lineTo(c - 6, c + 6); g.lineTo(0, c); g.lineTo(c - 6, c - 6); g.closePath(); g.fill()
  })
}

// The face as a picture (the same drawing as BadgeFace): with the foil on it the face has to be in the WebGL scene
async function faceTexture(m, id, level) {
  const url = await loadPhoto(id)
  if (!url) return null
  const img = new Image()
  img.src = url
  await img.decode()
  return canvasTexture(512, (g, s) => {
    g.fillStyle = m.light; g.fillRect(0, 0, s, s)
    g.drawImage(img, 0, 0, s, s)
    if (level < 2) return
    g.scale(s / 76, s / 76)
    g.fillStyle = INK; g.beginPath(); g.arc(58, 59, 8.6, 0, Math.PI * 2); g.fill()
    g.fillStyle = '#fff'; g.font = '700 11px "Fredoka Variable", Fredoka, sans-serif'; g.textAlign = 'center'
    g.fillText(String(level), 58, 63)
  })
}

let webgl                      // asked once: a phone allows few WebGL canvases, and each question takes one
export function webglAvailable() {
  try {
    const cv = document.createElement('canvas')
    return (webgl ??= !!(window.WebGLRenderingContext && (cv.getContext('webgl2') || cv.getContext('webgl'))))
  } catch { return false }
}

export function createMedal(container, { id = '', face, tier = 'gold', level = 1, locked = false, intro = true, size = 220, onReady } = {}) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const m = METAL[locked ? 'locked' : tier] || METAL.gold
  const disposables = []
  let over = false
  const keep = x => (disposables.push(x), x)

  // renderers: WebGL for the coin, CSS3D on top for the live face
  const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  const wide = Math.round(size * ROOM)
  gl.setSize(wide, wide)
  gl.outputColorSpace = THREE.SRGBColorSpace
  gl.toneMapping = THREE.ACESFilmicToneMapping
  gl.domElement.className = 'medal-gl'
  const css = new CSS3DRenderer()
  css.setSize(wide, wide)
  css.domElement.className = 'medal-css'
  for (const el of [gl.domElement, css.domElement]) el.style.left = el.style.top = `${(size - wide) / 2}px`
  container.append(gl.domElement, css.domElement)

  const scene = new THREE.Scene()
  const cssScene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(ROOM * Math.tan(Math.PI / 12))), 1, 0.1, 100)
  camera.position.set(0, 0.12, 7.7)

  const pmrem = new THREE.PMREMGenerator(gl)
  const env = keep(pmrem.fromScene(new RoomEnvironment(), 0.04).texture)
  pmrem.dispose()
  scene.environment = env
  const key = new THREE.DirectionalLight('#ffffff', 1.6)
  key.position.set(-3, 4, 6)
  const glint = new THREE.PointLight('#ffffff', 18, 12)
  scene.add(key, glint, new THREE.AmbientLight('#ffffff', 0.35))

  // sunburst (6.4 wide: it has faded out before the edge of the picture; softer on the dark card)
  const dark = document.documentElement.getAttribute('data-theme') === 'dark'
  const rays = new THREE.Mesh(keep(new THREE.PlaneGeometry(6.4, 6.4)),
    keep(new THREE.MeshBasicMaterial({ map: keep(raysTexture(m)), transparent: true, depthWrite: false, opacity: locked ? 0 : dark ? 0.3 : 0.85 })))
  rays.position.set(0, LIFT, -1.2)
  scene.add(rays)
  // the light effects take the sunburst's place on phones that get them (fx/medalLight.js), and give it back if they fail
  const light = locked ? null : createMedalLight(gl, { dark, onOff: () => { rays.visible = true; drawn = false } })
  let drawn = false            // the face is in the WebGL scene, under the foil; the live one is hidden
  if (light) {
    light.look(id, tier, level)
    if (intro) light.coming(0); else light.hit(-9)
    const aura = light.aura(6.4)
    aura.position.copy(rays.position)
    keep(aura.geometry); keep(aura.material)
    scene.add(aura)
    rays.visible = false
  }

  // the coin: a bevelled metal frame shaped by tier, ribbons behind, gems on top
  const coin = new THREE.Group()
  const metal = keep(new THREE.MeshStandardMaterial({ color: m.rim, metalness: 1, roughness: locked ? 0.55 : 0.2, envMapIntensity: 1.35 }))
  const shape = new THREE.Shape(OUTLINES[tier]().map(([x, y]) => new THREE.Vector2(x * U, -y * U)))
  const frameGeo = keep(new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: BEVEL,
    bevelSize: 0.06, bevelSegments: 4, curveSegments: 1 }))
  frameGeo.translate(0, 0, -DEPTH / 2)
  coin.add(new THREE.Mesh(frameGeo, metal))
  // a raised ring around the face, on both sides
  const ringGeo = keep(new THREE.TorusGeometry(RF * 1.04, 0.055, 16, 120))
  const ringF = new THREE.Mesh(ringGeo, metal); ringF.position.z = H
  const ringB = new THREE.Mesh(ringGeo, metal); ringB.position.z = -H
  coin.add(ringF, ringB)
  // front plate (under the live face) and back stamp
  const frontMat = keep(new THREE.MeshStandardMaterial({ color: m.light, metalness: 0.2, roughness: 0.6 }))
  const front = new THREE.Mesh(keep(new THREE.CircleGeometry(RF, 96)), frontMat)
  front.position.z = H + 0.003
  const back = new THREE.Mesh(keep(new THREE.CircleGeometry(RF, 96)),
    keep(new THREE.MeshStandardMaterial({ map: keep(backTexture(m)), metalness: 0.35, roughness: 0.45 })))
  back.position.z = -H - 0.003
  back.rotation.y = Math.PI
  coin.add(front, back)

  if (light) {
    light.metal(metal, R)
    const orbit = light.orbit(R * 3.5)      // in front of the light, behind the coin
    orbit.position.set(0, LIFT, -0.6)
    keep(orbit.geometry); keep(orbit.material)
    scene.add(orbit)
    faceTexture(m, id, level).then(map => {
      if (!map) return
      if (over || !light.on) { map.dispose(); return }
      const flat = new THREE.Mesh(front.geometry, keep(new THREE.MeshBasicMaterial({ map: keep(map), toneMapped: false })))
      flat.position.z = H + 0.008
      const foil = light.foil(RF)
      keep(foil.geometry); keep(foil.material)
      foil.position.z = H + 0.02
      coin.add(flat, foil)
      drawn = true
    }).catch(() => {})         // the live face stays
  }

  // ribbon tails in the family's colour
  const [ribbonColor] = locked ? ['#b7bcc6'] : (FAMILY_RIBBON[BADGE_FAMILY[id]] || FAMILY_RIBBON.streak)
  // ribbons keep their exact colour (no lighting or tone mapping to wash them out)
  const ribbonMat = keep(new THREE.MeshBasicMaterial({ color: ribbonColor, side: THREE.DoubleSide, toneMapped: false }))
  const ribbons = new THREE.Group()
  for (const side of [1, -1]) {
    const tail = new THREE.Shape(RIBBON_TAIL.map(([x, y]) => new THREE.Vector2(x * side * U, -y * U)))
    const g = keep(new THREE.ExtrudeGeometry(tail, { depth: 0.04, bevelEnabled: false }))
    const mesh = new THREE.Mesh(g, ribbonMat)
    mesh.position.z = -0.14
    ribbons.add(mesh)
  }
  coin.add(ribbons)

  // gems that catch the light
  const gems = []
  const gem = (color, x, y, s = 1, geo = null) => {
    const mat = keep(new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.05,
      emissive: color, emissiveIntensity: 0.25, flatShading: true }))
    const mesh = new THREE.Mesh(geo || keep(new THREE.OctahedronGeometry(0.19 * s)), mat)
    mesh.scale.y = geo ? 1 : 1.25
    if (geo) mesh.scale.setScalar(1.6)
    mesh.position.set(x * U, -y * U, H + 0.06)
    coin.add(mesh)
    gems.push(mesh)
  }
  if (!locked) {
    if (tier === 'gold') { gem('#ff5d73', 0, -0.97, 1.15); gem('#5ab0ff', -0.34, -0.92, 0.8); gem('#46d49a', 0.34, -0.92, 0.8) }
    if (tier === 'silver') gem('#bfe3ff', 0, -0.93, 1)
    if (tier === 'sakura') {
      const heart = new THREE.Shape()
      heart.moveTo(0, -0.1); heart.bezierCurveTo(-0.02, -0.06, -0.15, 0.0, -0.13, 0.08)
      heart.bezierCurveTo(-0.11, 0.15, -0.03, 0.15, 0, 0.09); heart.bezierCurveTo(0.03, 0.15, 0.11, 0.15, 0.13, 0.08)
      heart.bezierCurveTo(0.15, 0.0, 0.02, -0.06, 0, -0.1)
      gem('#ff4f8b', 0, -1.06, 1, keep(new THREE.ExtrudeGeometry(heart, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 })))
    }
  }
  scene.add(coin)

  // live face, in the same 3D space
  face.style.width = face.style.height = `${FACE_PX}px`
  const faceObj = new CSS3DObject(face)
  faceObj.scale.setScalar((RF * 2) / FACE_PX)
  faceObj.position.z = H + 0.008
  const cssCoin = new THREE.Group()
  cssCoin.add(faceObj)
  cssScene.add(cssCoin)

  // sparkles: a burst when the coin lands, then a few twinkling around it
  const N = 70
  const sparkGeo = keep(new THREE.BufferGeometry())
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3)
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  // coloured (not glowing) sparkles: the card behind is white, where a glow would vanish
  const sparkMat = keep(new THREE.PointsMaterial({ map: keep(sparkTexture()), size: 0.42, color: m.rim,
    transparent: true, depthWrite: false, opacity: 0 }))
  const sparks = new THREE.Points(sparkGeo, sparkMat)
  sparks.position.set(0, LIFT, 0.4)
  scene.add(sparks)
  let burstAt = -1
  function burst(t) {
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, sp = 1.6 + Math.random() * 2.6
      pos.set([Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 0], i * 3)
      vel.set([Math.cos(a) * sp, Math.sin(a) * sp, (Math.random() - 0.3) * 2], i * 3)
    }
    sparkGeo.attributes.position.needsUpdate = true
    burstAt = t
  }

  // motion
  let t0 = performance.now(), last = t0, raf = 0
  const born = t0              // the light's own clock: t0 moves when the coin has landed
  let introDone = !intro || still
  let spinV = 0, dragging = false, lastX = 0, moved = 0, extraSpin = 0
  function frame(now) {
    raf = requestAnimationFrame(frame)
    if (document.hidden) return
    const t = (now - t0) / 1000, ms = now - last, dt = Math.min(0.05, ms / 1000)
    last = now
    let ry = 0, rx = 0, z = 0, sc = 1
    if (!introDone) {
      const p = Math.min(1, t / 1.25)
      z = -9 * (1 - easeOutCubic(p))
      ry = -Math.PI * 4 * (1 - easeOutCubic(p))
      sc = 0.35 + 0.65 * easeOutBack(p)
      if (p > 0.82 && burstAt < 0) { burst(t); light?.hit((now - born) / 1000) }
      if (p >= 1) { introDone = true; t0 = now - 1250 }
    } else if (!still) {
      ry = 0.22 * Math.sin(t * 1.3)
      rx = 0.09 * Math.sin(t * 0.9)
    }
    // spinning by finger, with momentum, then back to the front
    if (!dragging) {
      extraSpin += spinV
      spinV *= 0.94
      if (Math.abs(spinV) < 0.002) {
        const target = Math.round(extraSpin / (Math.PI * 2)) * Math.PI * 2
        extraSpin += (target - extraSpin) * 0.12
        spinV = 0
      }
    }
    coin.rotation.set(rx, ry + extraSpin, 0)
    coin.position.set(0, LIFT, z)
    coin.scale.setScalar(sc)
    cssCoin.rotation.copy(coin.rotation)
    cssCoin.position.copy(coin.position)
    cssCoin.scale.copy(coin.scale)
    // the face hides when the coin shows its back
    const n = new THREE.Vector3(0, 0, 1).applyEuler(coin.rotation)
    face.style.visibility = n.z > 0.02 && !drawn ? 'visible' : 'hidden'
    gems.forEach((g, i) => { g.material.emissiveIntensity = 0.25 + 0.35 * Math.max(0, Math.sin(t * 2.4 + i * 2.1)) })
    ribbons.rotation.x = still ? 0 : 0.06 * Math.sin(t * 2.2)
    // a glint sliding across the metal
    glint.position.set(Math.sin(t * 0.8) * 3.2, Math.cos(t * 0.6) * 1.6 + 1, 3)
    if (!still) rays.rotation.z = t * 0.15
    rays.scale.setScalar(introDone ? 1 + 0.04 * Math.sin(t * 2) : sc)
    // sparkles fly out and fade
    if (burstAt >= 0) {
      const age = t - burstAt
      for (let i = 0; i < N * 3; i++) pos[i] += vel[i] * dt
      for (let i = 0; i < N * 3; i++) vel[i] *= 0.95
      sparkGeo.attributes.position.needsUpdate = true
      sparkMat.opacity = Math.max(0, 1 - age / 1.4)
      sparkMat.size = 0.42 * (1 + 0.3 * Math.sin(age * 20))
      if (age > 1.5) burstAt = -1
    }
    light?.tick((now - born) / 1000, ms, coin.rotation.y, sc)
    gl.render(scene, camera)
    css.render(cssScene, camera)
  }

  // drag (or tap) to spin
  const onDown = e => { dragging = true; lastX = e.clientX; moved = 0; container.setPointerCapture?.(e.pointerId) }
  const onMove = e => {
    if (!dragging) return
    const dx = e.clientX - lastX
    lastX = e.clientX; moved += Math.abs(dx)
    spinV = dx * 0.012
    extraSpin += spinV
  }
  const onUp = () => {
    if (!dragging) return
    dragging = false
    if (moved < 4) { spinV = 0.32; light?.ring((performance.now() - born) / 1000) }      // a tap: one quick spin
  }
  container.addEventListener('pointerdown', onDown)
  container.addEventListener('pointermove', onMove)
  container.addEventListener('pointerup', onUp)
  container.addEventListener('pointercancel', onUp)

  if (intro && !still) { coin.scale.setScalar(0.35) }
  raf = requestAnimationFrame(frame)
  onReady?.()

  return {
    spin() { spinV = 0.32 },
    dispose() {
      over = true
      cancelAnimationFrame(raf)
      container.removeEventListener('pointerdown', onDown)
      container.removeEventListener('pointermove', onMove)
      container.removeEventListener('pointerup', onUp)
      container.removeEventListener('pointercancel', onUp)
      disposables.forEach(d => d.dispose?.())
      gl.dispose()
      gl.forceContextLoss?.()
      gl.domElement.remove()
      css.domElement.remove()
    },
  }
}
