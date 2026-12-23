// Open a word (or a kanji) page over any screen, from anywhere:
//   lookUp({ kind: 'word', id: 'N5-0230', label: '明日' })    lookUp({ kind: 'kanji', ch: '日' })
//   lookUp({ kind: 'grammar', id: 'G-N4-012', label: '〜つもりだ' })
// App keeps them in one stack (LookUp.jsx), so a word opens its kanji and a kanji opens its words,
// and Telegram's back button steps back through them. A new kind adds one case in LookUp.jsx.
export function lookUp(item) {
  window.dispatchEvent(new CustomEvent('lookup', { detail: item }))
}

// Props that make any word (or grammar point, kind: 'grammar') on screen open its page: <span {...wordLink(w)}>…</span>
export function wordLink(w) {
  if (!w?.id) return {}
  const go = e => { e.stopPropagation(); lookUp({ kind: w.kind === 'grammar' ? 'grammar' : 'word', id: w.id, label: w.kanji }) }
  return {
    role: 'button', tabIndex: 0, 'data-word-link': '',
    onClick: go, onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(e) } },
    onPointerDown: e => e.stopPropagation(),       // a swipe card must not take the tap as a swipe
  }
}
