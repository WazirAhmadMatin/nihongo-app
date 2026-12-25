// The small door to glow.js: phones that don't get the light effects download nothing, and a failed
// download only means no light.
import { canFireworks } from './capable'

let asked, glow                // the download, and the module once it is here

export function warmGlow() {
  if (canFireworks()) asked ??= import('./glow').then(m => { glow = m; m.warm() }).catch(() => {})
}
// Both start in the same moment as the tap: the element may leave the page right after it.
// Not downloaded yet: this once goes without.
export function glowAround(el) { if (glow) glow.around(el); else warmGlow() }
export function glowAlong(el, lines, whole) { if (glow) glow.along(el, lines, whole); else warmGlow() }
