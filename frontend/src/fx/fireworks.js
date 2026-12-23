// One short fireworks show on a black canvas that fx.css lays over the page (the effect itself: vendor/fireworksBloom.js).
// Loaded only on phones that pass canFireworks().
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { createFireworksBloomEffect } from './vendor/fireworksBloom'

const SLOW_FRAME = 34          // ms; an average above this over the first frames ends the show

export async function playFireworks(host, { onEnd, onSlow } = {}) {
  const renderer = new WebGLRenderer({ alpha: false, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.setSize(host.clientWidth, host.clientHeight)
  renderer.setClearColor(0x000000, 1)
  const scene = new Scene()
  const camera = new PerspectiveCamera(50, host.clientWidth / host.clientHeight, 0.1, 200)
  camera.position.set(0, 7, 54)             // bursts fill the upper two thirds, above the tab bar
  camera.lookAt(0, 7, 0)
  const fx = createFireworksBloomEffect({
    color: '#2dd4bf', colorB: '#ff6b5e', colorC: '#ffd257', colorD: '#ff9a5c',
    fireworkCount: 9, density: 0.4, launchSpread: 0.5, glowIntensity: 0, speed: 1.25,
  })
  // no ground, smoke or white flash: only the sparks over the page
  for (const id of ['ground-launch-flash', 'mortar-muzzle-jet', 'mortar-launch-sparks', 'rocket-trail-smoke',
    'burst-ignition-flash', 'burst-illuminated-clouds', 'sky-ambient-halo', 'ground-sky-bounce']) fx.setLayerVisibility(id, false)
  scene.add(fx.group)

  let raf = 0, over = false
  function stop() {
    if (over) return
    over = true
    cancelAnimationFrame(raf)
    renderer.domElement.remove()
    fx.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    onEnd?.()
  }
  try {
    fx.seek(1.6)                                  // every layer on, so all shaders are ready before the show
    await renderer.compileAsync(scene, camera)
    fx.reset()
  } catch (e) { stop(); throw e }
  if (over || !host.isConnected) { stop(); return stop }
  host.append(renderer.domElement)

  let last = 0, frames = 0, spent = 0
  const tick = now => {
    const ms = last ? now - last : 16
    last = now
    if (document.hidden) { stop(); return }
    if (++frames > 6 && frames <= 36) {
      spent += ms
      if (frames === 36 && spent / 30 > SLOW_FRAME) { onSlow?.(); stop(); return }
    }
    fx.update(Math.min(ms, 50) / 1000)
    renderer.render(scene, camera)
    if (fx.finished) stop()
    else raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return stop
}
