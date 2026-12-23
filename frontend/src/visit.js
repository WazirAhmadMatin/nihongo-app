// What the app remembers while someone is on one screen: the kanji pane, the open IT step, the
// Progress view, the badge shelf tab, the quiz's custom options. It lives only in memory and is
// cleared whenever they move to another main screen or come back to the app, so every visit
// starts on a section's front page with its options folded away (Matin, Dec 16 2026).
export const visit = {}
export function resetVisit(keep = null) {
  for (const k of Object.keys(visit)) delete visit[k]
  if (keep) Object.assign(visit, keep)
}
