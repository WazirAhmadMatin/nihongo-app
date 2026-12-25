// Which phones get the show. Two kinds: the light effects (plain WebGL, a few kB each) run on middle phones too, a little
// less sharp; the 3D fireworks (three.js) only on strong ones. Every other phone keeps the paper confetti and the plain
// CSS and downloads nothing extra.

// A light effect ran badly: no more of any until the app is opened again. A second time soon after: none for a week.
// Never for good, because a phone can be slow for a while (another app, saving battery, an update).
const SLOW = 'fxSlow', STRIKE = 'lightsStrike', REST = 'lightsRest', WEEK = 7 * 864e5
const since = key => Date.now() - Number(localStorage.getItem(key) || 0)

// The 3D fireworks ran badly: paper confetti in their place for a week, the light effects stay
export function markSlow() { try { localStorage.setItem(SLOW, String(Date.now())) } catch { /* private mode */ } }

let tired = false
export function strike() {
  if (tired) return
  tired = true
  try {
    const again = since(STRIKE) < WEEK
    localStorage.setItem(again ? REST : STRIKE, String(Date.now()))
    if (again) localStorage.removeItem(STRIKE)
  } catch { /* private mode */ }
}
export function forgive() { tired = false; try { for (const key of [SLOW, STRIKE, REST]) localStorage.removeItem(key) } catch { /* private mode */ } }

// Whether an effect runs too slowly: the middle frame of `need` ones is longer than `limit` ms. A few long frames are
// only something else loading, so they don't count.
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1]
export function pace(limit, need, skip = 6) {
  const list = []
  let n = 0
  return {
    slow(ms) { if (n++ >= skip && list.length < need) { list.push(ms); return list.length === need && middle(list) > limit } return false },
    wasSlow: () => list.length > 7 && middle(list) > limit,         // for a short effect, asked when it ends
  }
}

// 0: none, 1: the light effects, 2: the fireworks too
function deviceLevel() {
  const n = navigator, ua = n.userAgent || '', cores = n.hardwareConcurrency || 0
  if (/Android/i.test(ua)) {
    // Telegram for Android ends its user agent with its own verdict: (…; Android 14; SDK 34; HIGH)
    const tg = /Telegram-Android.*;\s*(LOW|AVERAGE|HIGH)\)/i.exec(ua)?.[1].toUpperCase(), memory = n.deviceMemory || 0      // 1, 2, 4 or 8, rounded
    if (tg === 'LOW' || cores < 6 || memory < 4) return 0
    return tg !== 'AVERAGE' && cores >= 8 && memory >= 6 ? 2 : 1
  }
  // iOS 17 needs an iPhone XR/XS (2018) or newer
  const ios = Number(/(?:iPhone|CPU) OS (\d+)_/.exec(ua)?.[1] || 0)
  if (ios) return ios >= 17 ? 2 : ios === 16 ? 1 : 0
  return cores >= 8 ? 2 : cores >= 4 ? 1 : 0
}

// The graphics chip behind WebGL 2, or '' when there is none or the processor pretends to be one
function gpuName() {
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
  if (!gl) return ''
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String((info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|software|basic render/i.test(name) ? '' : name
}

let device, gpu
const level = () => (device ??= deviceLevel())
const real = () => (gpu ??= gpuName())

// Why this phone gets no light effects now; '' when it does
export function noLights() {
  try {
    if (tired) return 'an effect ran slowly in this visit'
    if (since(REST) < WEEK) return 'effects ran slowly twice, off for a week'
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'the phone asks for less motion (or its animations are off)'
    const net = navigator.connection
    if (net?.saveData) return 'data saver is on'
    if (/2g/.test(net?.effectiveType || '')) return 'very slow connection'
    if (!level()) return 'the phone is not strong enough'
    if (!real()) return 'no graphics chip for WebGL 2'
    return ''
  } catch (e) { return `check failed: ${e.message}` }
}
export const canLights = () => !noLights()
export const sharpness = most => Math.min(window.devicePixelRatio || 1, level() === 2 ? most : 1)      // canvas pixels per CSS pixel

export function canFireworks() {
  try { return since(SLOW) > WEEK && canLights() && level() === 2 && !/3g/.test(navigator.connection?.effectiveType || '') } catch { return false }
}

// For the owner's page: what the check saw on this phone
export function lightsReport() {
  const n = navigator, tg = /Telegram-Android.*;\s*(LOW|AVERAGE|HIGH)\)/i.exec(n.userAgent || '')?.[1]
  return { why: noLights(), fireworks: canFireworks(), slow: since(SLOW) < WEEK, facts: [
    tg && `Telegram says ${tg.toUpperCase()}`, `${n.hardwareConcurrency || '?'} cores`, n.deviceMemory && `${n.deviceMemory} GB`,
    n.connection?.effectiveType, real() || 'no graphics chip', `level ${level()} of 2`].filter(Boolean).join(' · ') }
}
