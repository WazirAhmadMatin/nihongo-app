// Drifting ink (mist.js) for a React screen. `find(root)` lists its texts when `key` changes; phones that don't get
// the light effects, and reduced motion, keep the screen as its CSS draws it.
import { useEffect } from 'react'
import { canFireworks } from './capable'
import './fx.css'

export function useMist(root, key, find) {
  useEffect(() => {
    if (!canFireworks()) return
    let gone = false, off
    import('./mist').then(m => {
      const texts = !gone && root.current ? find(root.current) : []
      if (texts.length) off = m.mist(root.current, texts)
    }).catch(() => {})
    return () => { gone = true; off?.() }
  }, [key])                                    // eslint-disable-line react-hooks/exhaustive-deps
}
