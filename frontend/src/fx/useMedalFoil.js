// The foil on the shelf's earned medals (medalFoil.js) for a React screen: laid again when `key` changes.
import { useEffect } from 'react'
import { canLights } from './capable'
import './fx.css'

export function useMedalFoil(host, key) {
  useEffect(() => {
    if (!canLights()) return
    let gone = false, off
    import('./medalFoil').then(m => { if (!gone && host.current) off = m.foilMedals(host.current) }).catch(() => {})
    return () => { gone = true; off?.() }
  }, [key])                                    // eslint-disable-line react-hooks/exhaustive-deps
}
