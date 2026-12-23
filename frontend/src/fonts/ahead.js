// The font files that the text of an answer needs, fetched before the screen that shows it
export function fontsFor(data, ...weights) {
  const text = [...new Set(JSON.stringify(data ?? '').match(/[\u3041-\u30ff\u3400-\u9fff]/g))].join('')
  for (const w of text ? weights : []) document.fonts?.load(`${w} 20px 'Klee App'`, text).catch(() => {})
}
