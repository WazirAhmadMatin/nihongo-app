// The big title on top of a main tab, with its chips or buttons at the end (Home has its own)
export default function TabHead({ title, children }) {
  return (
    <header className="today-row tab-head">
      <h1 className="today-title">{title}</h1>
      <div className="today-chips">{children}</div>
    </header>
  )
}
