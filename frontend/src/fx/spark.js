// The small door to glow.js and ink.js: phones that don't get the light effects download nothing, and a failed
// download only means no light.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { canLights } from './capable'
import './fx.css'

let asked, glow                // the download, and the module once it is here

export function warmGlow() {
  if (canLights()) asked ??= import('./glow').then(m => { glow = m; m.warm() }).catch(() => {})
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

// The light of an answer button that turns green or red. state: correct | wrong | reveal, anything else is no light.
// On the button: ref, and touch(event) in its onClick, so that the ink opens where the finger was.
export function useAnswerLight(state) {
  const ref = useRef(null), tap = useRef(null)
  useEffect(warmGlow, [])
  useEffect(() => {
    if (state === 'correct') glowRight(ref.current)
    else if (state === 'wrong') glowWrong(ref.current, tap.current)
    else if (state === 'reveal') glowTold(ref.current)
  }, [state])
  function touch(e) {
    const r = e.currentTarget.getBoundingClientRect()
    tap.current = e.detail ? [e.clientX - r.left, e.clientY - r.top] : null          // by keyboard: from the middle
  }
  return { ref, touch }
}

// For the owner's page: what this phone refused to draw, '' when all of it works
export async function lightsTrouble() {
  const all = [['light', () => import('./glow')], ['ink', () => import('./ink')], ['medals', () => import('./medalFoil')]]
  const found = await Promise.all(all.map(([name, get]) => get().then(m => m.trouble(), e => e.message).then(x => x && `${name}: ${x}`)))
  return found.filter(Boolean).join('; ')
}

// Ink (ink.js): the reviewed card and the tapped tab
let askedInk, ink
export function warmInk() {
  if (canLights()) askedInk ??= import('./ink').then(m => { ink = m; m.warm() }).catch(() => {})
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
    if (!on || !ref.current || !canLights()) return
    let gone = false, off
    warmGlow()
    asked?.then(() => { if (!gone && ref.current) off = glow?.voice(ref.current) })
    return () => { gone = true; off?.() }
  }, [on])
  return ref
}
