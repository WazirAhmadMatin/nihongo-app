// While something loads: our cat catches a あ bubble, on a loop (one still frame with "reduce
// motion"). The sprite is public/cat-loading.webp, cut by tools/cut_art.py; index.html shows the
// same cat before the app starts. <Loading text="読み込み中…" />
export default function Loading({ text, size = 120, className = 'loading' }) {
  return (
    <div className={className} role="status" aria-live="polite">
      <span className="cat-load" style={{ '--s': `${size}px` }} aria-hidden="true" />
      {text}
    </div>
  )
}
