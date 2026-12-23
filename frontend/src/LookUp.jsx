// The word, kanji and grammar pages that open over any screen (see lookup.js). One stack for the whole app:
// the newest page is on top; back (Telegram's button, ✕ or a tap outside) closes it.
import { lazy, Suspense, useEffect, useState } from 'react'
import { useBack, navigate } from './hooks/useTelegram'
import { reloadOnce } from './update'
// The pages' styles stay in the first file: loaded later they would override index.css
import './grammar/grammar.css'
import './grammar/play.css'
import './grammar/page.css'
import './word.css'

// Not in the first download; App fetches them quietly once Home is up (preloadPages)
const WordSheet = lazy(() => import('./WordSheet').catch(reloadOnce))
const PointSheet = lazy(() => import('./grammar/Point').then(m => ({ default: m.PointSheet })).catch(reloadOnce))
export const preloadPages = () => Promise.all([import('./WordSheet'), import('./home/Tutor')])
const KanjiPage = lazy(() => import('./tabs/KanjiTab').then(m => ({ default: m.KanjiPage })).catch(reloadOnce))

export default function LookUp({ path }) {
  const [stack, setStack] = useState([])
  useEffect(() => {
    const on = e => setStack(s => {
      const it = e.detail, top = s[s.length - 1]
      if (top && top.kind === it.kind && top.id === it.id && top.ch === it.ch) return s
      return [...s.slice(-5), it]                       // a few deep at most
    })
    window.addEventListener('lookup', on)
    return () => window.removeEventListener('lookup', on)
  }, [])
  useEffect(() => { setStack([]) }, [path])             // a new screen starts with none open
  const pop = () => setStack(s => s.slice(0, -1))
  useBack(pop, stack.length > 0, { over: true })
  if (!stack.length) return null
  const top = stack[stack.length - 1]
  const below = stack[stack.length - 2]
  const prevLabel = below ? (below.kind === 'kanji' ? below.ch : below.label) : null
  if (top.kind === 'word') return <Suspense fallback={null}><WordSheet key={top.id} id={top.id} onClose={pop} prev={prevLabel} /></Suspense>
  if (top.kind === 'grammar') return <Suspense fallback={null}><PointSheet key={top.id} id={top.id} onClose={pop} prev={prevLabel} /></Suspense>
  if (top.kind === 'kanji') return (
    <Suspense fallback={null}>
      <KanjiPage key={top.ch} ch={top.ch} onClose={pop} prev={prevLabel} onBack={pop}
        onOpen={ch => setStack(s => [...s, { kind: 'kanji', ch }])}
        onPractice={ch => { setStack([]); navigate('kanji', null, { kanjiPractice: ch }) }} />
    </Suspense>
  )
  return null
}
