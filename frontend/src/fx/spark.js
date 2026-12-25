// The small door to glow.js and ink.js: phones that don't get the light effects download nothing, and a failed
// download only means no light.
import { useEffect, useRef } from 'react'
import { canFireworks } from './capable'
import './fx.css'

let asked, glow                // the download, and the module once it is here

export function warmGlow() {
  if (canFireworks()) asked ??= import('./glow').then(m => { glow = m; m.warm() }).catch(() => {})
}
// Both start in the same moment as the tap: the element may leave the page right after it.
// Not downloaded yet: this once goes without.
export function glowAround(el) { if (glow) glow.around(el); else warmGlow() }
export function glowAlong(el, lines, whole) { if (glow) glow.along(el, lines, whole); else warmGlow() }

// Ink (ink.js): the reviewed card and the tapped tab
let askedInk, ink
export function warmInk() {
  if (canFireworks()) askedInk ??= import('./ink').then(m => { ink = m; m.warm() }).catch(() => {})
}
export function inkCard(el, grade) { return !!(el && ink?.card(el, grade)) }      // false: the card has to leave by itself
export function inkDrop(el) { if (ink) ink.drop(el); else warmInk() }

// While a voice plays, its waves leave the button that started it: put the ref on that button
export function useVoiceGlow(on) {
  const ref = useRef(null)
  useEffect(() => {
    if (!on || !ref.current || !canFireworks()) return
    let gone = false, off
    warmGlow()
    asked?.then(() => { if (!gone && ref.current) off = glow?.voice(ref.current) })
    return () => { gone = true; off?.() }
  }, [on])
  return ref
}
