// Which phones get the 3D fireworks. Every other phone keeps the paper confetti and downloads
// nothing extra: when in doubt the answer is no.
const SLOW = 'fxSlow'          // set once the fireworks ran badly on this phone

export function markSlow() { try { localStorage.setItem(SLOW, '1') } catch { /* private mode */ } }

// A small effect ran badly: no more of any until the app is opened again, and none at all after the second time
// (once can be a busy moment: a download, another app)
const STRIKES = 'fxStrikes'
let tired = false
export function strike() {
  if (tired) return
  tired = true
  try {
    if (localStorage.getItem(STRIKES)) markSlow()
    else localStorage.setItem(STRIKES, '1')
  } catch { /* private mode */ }
}

function strongDevice() {
  const n = navigator, ua = n.userAgent || ''
  const cores = n.hardwareConcurrency || 0
  if (/Android/i.test(ua)) {
    // Telegram for Android ends its user agent with its own verdict: (…; Android 14; SDK 34; HIGH)
    const tg = /Telegram-Android[^(]*\([^)]*;\s*(LOW|AVERAGE|HIGH)\)/i.exec(ua)
    if (tg && tg[1].toUpperCase() !== 'HIGH') return false
    return cores >= 8 && (n.deviceMemory || 0) >= 6
  }
  // iOS 17 needs an iPhone XR/XS (2018) or newer
  const ios = /(?:iPhone|CPU) OS (\d+)_/.exec(ua)
  if (ios) return Number(ios[1]) >= 17
  return cores >= 8
}

// A real graphics chip behind WebGL 2, not one the processor pretends to be
function realGpu() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  if (!gl) return false
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software|basic render/i.test(name)
}

let answer
export function canFireworks() {
  if (tired) return false
  try {
    if (localStorage.getItem(SLOW)) return false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    const net = navigator.connection
    if (net?.saveData || /2g|3g/.test(net?.effectiveType || '')) return false
    return (answer ??= strongDevice() && realGpu())
  } catch { return false }
}
