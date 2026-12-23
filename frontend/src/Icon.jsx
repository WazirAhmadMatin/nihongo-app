// Small hand-drawn-style icon set (24×24, 2.2px rounded strokes). Colour comes from currentColor.
const P = {
  home:   <><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v8.5a1 1 0 0 0 1 1h3.5v-5h3v5H17a1 1 0 0 0 1-1V10" /></>,
  cards:  <><rect x="7.5" y="4.5" width="11" height="14" rx="2.5" transform="rotate(8 13 11.5)" /><rect x="4.5" y="6" width="11" height="14" rx="2.5" /><path d="M8 11h4M8 14.5h2.5" /></>,
  quiz:   <><path d="M13.5 3.5 6 13h5.5l-1 7.5L18 11h-5.5z" /></>,
  book:   <><path d="M4.5 5.5c2.5-1 5-1 7.5.8 2.5-1.8 5-1.8 7.5-.8v13c-2.5-1-5-1-7.5.8-2.5-1.8-5-1.8-7.5-.8z" /><path d="M12 6.3v13" /></>,
  me:     <><path d="M5.5 9.5V4.8l3.7 2.4a9 9 0 0 1 5.6 0l3.7-2.4v4.7c.9 1.1 1.4 2.4 1.4 3.8 0 3.7-3.5 6.2-7.9 6.2s-7.9-2.5-7.9-6.2c0-1.4.5-2.7 1.4-3.8z" /><path d="M9 12.6h.01M15 12.6h.01M11 15.6c.6.5 1.4.5 2 0" /></>,
  chart:  <><path d="M5 19.5V11M10 19.5V6M15 19.5v-6M20 19.5V9" /></>,
  gear:   <><circle cx="12" cy="12" r="5.6" /><circle cx="12" cy="12" r="2" /><path strokeWidth="3.4" d="M18.2 12.0L21.0 12.0 M16.4 16.4L18.4 18.4 M12.0 18.2L12.0 21.0 M7.6 16.4L5.6 18.4 M5.8 12.0L3.0 12.0 M7.6 7.6L5.6 5.6 M12.0 5.8L12.0 3.0 M16.4 7.6L18.4 5.6" /></>,
  flame:  <><path d="M12 21c-3.6 0-6-2.4-6-5.6 0-3.3 2.6-4.7 3.4-8.4 2 1.2 3 3 3 4.6 1-1 1.4-2.2 1.4-3.6 2.4 1.7 4.2 4.3 4.2 7.4 0 3.2-2.4 5.6-6 5.6z" /></>,
  flag:   <><path d="M6 21V4.5" /><path d="M6 5h11l-2.5 4L17 13H6" /></>,
  check:  <><path d="m5 12.5 4.5 4.5L19 7.5" /></>,
  x:      <><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6" /><path d="m15 15 5 5" /></>,
  plus:   <><path d="M12 5v14M5 12h14" /></>,
  chev:   <><path d="m9.5 6 6 6-6 6" /></>,
  sound:  <><path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  mute:   <><path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></>,
  trophy: <><path d="M8 4.5h8v5a4 4 0 0 1-8 0z" /><path d="M8 6.5H5.5a2.5 2.5 0 0 0 2.7 3.5M16 6.5h2.5a2.5 2.5 0 0 1-2.7 3.5M12 13.5v3.5M8.5 20h7M9.5 17h5" /></>,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r=".6" /></>,
  kanji:  <><path d="M12 3.5v2.2" /><path d="M5 9V6.5h14V9" /><path d="M8.2 10.5h7.6l-3.8 3" /><path d="M12 13.5v5.3c0 1.2-.8 1.7-2.4 1.7" /><path d="M5.5 15.6h13" /></>,
  lock:   <><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  play:   <><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></>,
  pause:  <><path d="M8.5 6v12M15.5 6v12" strokeWidth="3.2" /></>,
  bell:   <><path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  calendar:<><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></>,
  train:  <><rect x="6" y="3.5" width="12" height="14" rx="3" /><path d="M6 10.5h12M9 14.5h.01M15 14.5h.01M8.5 21l2-3.5M15.5 21l-2-3.5" /></>,
  send:   <><path d="M4 11.5 20 4l-6.5 16-2.5-6.5z" /></>,
  film:   <><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M10 9.3v5.4l4.5-2.7z" fill="currentColor" /></>,
  replay: <><path d="M5 12a7 7 0 1 0 2.2-5.1" /><path d="M5 4.5v4h4" /></>,
  sparkle:<><path d="M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2" /></>,
}

export default function Icon({ name, size = 22, stroke = 2.2, className = '', ...rest }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {P[name]}
    </svg>
  )
}
