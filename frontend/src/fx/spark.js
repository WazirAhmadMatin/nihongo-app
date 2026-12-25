// The small door to glow.js and ink.js: phones that don't get the light effects download nothing, and a failed
// download only means no light.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { canFireworks } from './capable'
import './fx.css'

let asked, glow                // the download, and the module once it is here

export function warmGlow() {
  if (canFireworks()) asked ??= import('./glow').then(m => { glow = m; m.warm() }).catch(() => {})
}
// Both start in the same moment as the tap: the element may leave the page right after it.
// Not downloaded yet: this once goes without.
const ask = (kind, el, more) => { if (glow) glow.ask(kind, el, more); else warmGlow() }
let row = 0                    // right answers in a row: from the third on, sparks fly too
export const glowRight = el => ask('right', el, ++row)
export const glowWrong = (el, tap) => { row = 0; ask('wrong', el, tap) }      // tap: where the finger was, in px on the button
export const glowTold = el => { row = 0; ask('told', el) }                     // the right answer, shown after a wrong one or when time is up
export const glowRise = (el, what) => ask('rise', el, what)                    // sparks or hearts (see rise in glow.js)
export function glowAlong(el, lines, whole) { if (glow) glow.along(el, lines, whole); else warmGlow() }

// Ink (ink.js): the reviewed card and the tapped tab
let askedInk, ink
export function warmInk() {
  if (canFireworks()) askedInk ??= import('./ink').then(m => { ink = m; m.warm() }).catch(() => {})
}
export function inkCard(el, grade) { return !!(el && ink?.card(el, grade)) }      // false: the card has to leave by itself
export function inkRise(el) { if (ink) return ink.rise(el); warmInk() }
export function inkDrop(el) { if (ink) ink.drop(el); else warmInk() }

// A word or letter met for the first time comes up out of ink: put the ref on the element that holds only its text.
// Without the module yet it is simply there.
export function useInkRise(text) {
  const ref = useRef(null)
  useLayoutEffect(() => (text && ref.current ? inkRise(ref.current) : undefined), [text])
  return ref
}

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
