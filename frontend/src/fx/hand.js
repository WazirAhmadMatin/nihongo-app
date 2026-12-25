// The finger and the tilt of the phone, for effects that answer them. Both only listen: a tap or a scroll does its job as ever.

// tell(x, y): where the finger (or the mouse) is on the screen. Returns how to stop.
export function onFinger(tell) {
  const touch = e => { const f = e.touches[0]; if (f) tell(f.clientX, f.clientY) }
  const mouse = e => { if (e.pointerType === 'mouse') tell(e.clientX, e.clientY) }
  const quiet = { passive: true }
  window.addEventListener('touchstart', touch, quiet)
  window.addEventListener('touchmove', touch, quiet)          // goes on during a scroll, where pointermove ends
  window.addEventListener('pointermove', mouse, quiet)
  return () => {
    window.removeEventListener('touchstart', touch)
    window.removeEventListener('touchmove', touch)
    window.removeEventListener('pointermove', mouse)
  }
}

// tell(side): how far the phone leans to its side since it was first held, -1 to 1. Through Telegram (Bot API 8.0).
// Elsewhere only where the browser gives it without asking the person: never a permission prompt for a lantern.
export function onTilt(tell) {
  let rest = null
  const lean = side => {
    if (typeof side !== 'number' || Number.isNaN(side)) return
    rest ??= side
    rest += (side - rest) * .01                               // the way they hold it becomes the new middle
    tell(Math.max(-1, Math.min(1, (side - rest) / .5)))
  }
  const tg = window.Telegram?.WebApp, sensor = tg?.DeviceOrientation
  if (tg?.initData) {
    if (!sensor || !tg.isVersionAtLeast?.('8.0')) return () => {}
    const read = () => lean(sensor.gamma)
    try { tg.onEvent('deviceOrientationChanged', read); sensor.start({ refresh_rate: 50 }) } catch { return () => {} }
    return () => { try { tg.offEvent('deviceOrientationChanged', read); sensor.stop() } catch { /* already closed */ } }
  }
  if (!window.DeviceOrientationEvent || DeviceOrientationEvent.requestPermission) return () => {}
  const read = e => { if (e.gamma != null) lean(e.gamma * Math.PI / 180) }
  window.addEventListener('deviceorientation', read)
  return () => window.removeEventListener('deviceorientation', read)
}
