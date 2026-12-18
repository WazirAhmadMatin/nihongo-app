// Open a word (or a kanji) page over any screen, from anywhere:
//   lookUp({ kind: 'word', id: 'N5-0230', label: '明日' })    lookUp({ kind: 'kanji', ch: '日' })
// App keeps them in one stack (LookUp.jsx), so a word opens its kanji and a kanji opens its words,
// and Telegram's back button steps back through them. A new kind (grammar points) adds one case
// in LookUp.jsx and calls lookUp({ kind: 'grammar', id }) the same way.
export function lookUp(item) {
  window.dispatchEvent(new CustomEvent('lookup', { detail: item }))
}

// Props that make any word on screen open its page: <span {...wordLink(w)}>…</span>
export function wordLink(w) {
  if (!w?.id) return {}
  const go = e => { e.stopPropagation(); lookUp({ kind: 'word', id: w.id, label: w.kanji }) }
  return {
    role: 'button', tabIndex: 0, 'data-word-link': '',
    onClick: go, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e) } },
    onPointerDown: e => e.stopPropagation(),       // a swipe card must not take the tap as a swipe
  }
}
