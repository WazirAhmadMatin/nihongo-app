// One switch for every sound the app plays (word clips, alphabet clips, IT clips, the phone's voice).
// Moving to another screen calls stopAllSounds(), so a clip that was still loading on a slow
// connection never starts playing on the next screen. Each audio module listens for 'stopsounds'.
export function stopAllSounds() {
  try { window.speechSynthesis?.cancel() } catch { /* no speech on this phone */ }
  window.dispatchEvent(new Event('stopsounds'))
}

export function onStopSounds(f) {
  window.addEventListener('stopsounds', f)
  return () => window.removeEventListener('stopsounds', f)
}
