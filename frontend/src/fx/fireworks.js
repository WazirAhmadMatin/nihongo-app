// One short fireworks show over the page, which stays as it is underneath (the effect itself: vendor/fireworksBloom.js).
// Loaded only on phones that pass canFireworks().
import {
  HalfFloatType, Mesh, NoBlending, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer, WebGLRenderTarget,
} from 'three'
import { createFireworksBloomEffect } from './vendor/fireworksBloom'

const SLOW_FRAME = 34          // ms; an average above this over the first frames ends the show

// Light can't show on a white page, so in the light theme the sparks are painted on it like ink:
// how bright a spark is becomes how solid it is, and its colour is made deeper.
function makeInk(renderer) {
  const size = renderer.getDrawingBufferSize(new Vector2())
  // half floats keep the colour of sparks brighter than white
  const target = new WebGLRenderTarget(size.x, size.y, { depthBuffer: false, type: HalfFloatType })
  const material = new ShaderMaterial({
    uniforms: { sky: { value: target.texture } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D sky; varying vec2 at;
      void main() {
        vec3 light = texture2D(sky, at).rgb;
        float bright = max(light.r, max(light.g, light.b));
        vec3 hue = light / max(bright, 0.001);
        float white = min(hue.r, min(hue.g, hue.b));             // a white-hot core would only hide the text
        float solid = smoothstep(0.03, 0.8, bright) * (1.0 - smoothstep(0.75, 1.0, white));
        gl_FragColor = vec4(pow(hue, vec3(1.5)) * 0.9 * solid, solid);
      }`,
    blending: NoBlending, depthTest: false, depthWrite: false,
  })
  const quad = new Mesh(new PlaneGeometry(2, 2), material)
  const page = new Scene().add(quad), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  return {
    render(scene, camera) {
      renderer.setRenderTarget(target); renderer.render(scene, camera)
      renderer.setRenderTarget(null); renderer.render(page, eye)
    },
    dispose() { target.dispose(); material.dispose(); quad.geometry.dispose() },
  }
}

export async function playFireworks(host, { dark = false, onEnd, onSlow } = {}) {
  const renderer = new WebGLRenderer({ alpha: !dark, antialias: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.setSize(host.clientWidth, host.clientHeight)
  renderer.setClearColor(0x000000, 1)
  const ink = dark ? null : makeInk(renderer)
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
    ink?.dispose()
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
    if (ink) ink.render(scene, camera)
    else renderer.render(scene, camera)
    if (fx.finished) stop()
    else raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  return stop
}
