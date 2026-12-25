// Owner-only dashboard (ADMIN_CHAT_ID): usage, funnel, weekly cohorts, survival, what stayers do
// first, hardest words. Numbers come from backend/retention.py, the same code as analysis/.
// English only: it's for the owner. Hover or long-press a mark for its exact numbers.
import { useEffect, useState } from 'react'
import { api } from '../api'
import Loading from '../Loading'
import { forgive, lightsReport } from '../fx/capable'
import { lightsTrouble } from '../fx/spark'

const pct = v => (v == null ? '–' : `${Math.round(v * 100)}%`)
const short = d => { const [, m, day] = d.split('-'); return `${+m}/${+day}` }

export default function AdminTab() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  const [group, setGroup] = useState('all')
  useEffect(() => { api.adminStats().then(setD).catch(e => setErr(e.message)) }, [])
  if (err) return <div className="screen admin"><Lights /><div className="empty">{err}</div></div>
  if (!d) return <Loading text="Loading…" />
  const s = d.survival
  return (
    <div className="screen admin">
      <Lights />
      <div className="adm-tiles">
        <Tile k={d.users} label="users" />
        <Tile k={d.now.open_today} label="opened today" />
        <Tile k={d.now.open_week} label="opened, 7 days" />
        <Tile k={s.median_days == null ? '–' : `${s.median_days}d`} label="median stay" />
      </div>
      <p className="note">Data to {d.today} (Tokyo). Redesign went live {d.redesign}: “after” = joined on or after it.
        {d.tracking_since && <> App opens logged since {d.tracking_since}.</>}</p>

      <Card title="Funnel" right={
        <div className="seg adm-seg">{['all', 'before', 'after'].map(g =>
          <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}</div>}>
        <Funnel steps={d.funnel[group]} />
        <p className="note">Day-N steps count only people who joined at least N days ago.</p>
      </Card>

      <Card title="Daily users (30 days)">
        <Usage rows={d.usage} redesign={d.redesign} />
      </Card>

      <Card title="Weekly cohorts">
        <Cohorts rows={d.cohorts} />
        <p className="note">Share of each join week active in week 0, 1, 2 … after joining.</p>
      </Card>

      <Card title="How long learners stay">
        <Survival s={s} />
        <p className="note">Kaplan–Meier, learners only. Churned = {s.churn_days} quiet days; {s.churned} so far.
          {s.logrank_p != null && <> Log-rank p = {s.logrank_p.toFixed(3)}.</>}</p>
      </Card>

      <Card title="Day 0–1 vs. back after a week">
        <Features rows={d.features} />
        <p className="note">Correlation, not cause. Small groups (n &lt; 5) are faded. Details: analysis/README.md.</p>
      </Card>

      <Card title="Hardest words">
        {d.hardest.length ? <ol className="adm-list">{d.hardest.map(w =>
          <li key={w.id}><span className="jp" lang="ja">{w.kanji}</span> <span className="adm-hint">{w.reading} · {w.english}</span>
            <b>{pct(w.miss_rate)}</b><span className="adm-hint"> of {w.tries}</span></li>)}</ol>
          : <div className="adm-hint">Not enough answers yet (5+ per word).</div>}
      </Card>

      <Card title="Screens and taps (7 days)">
        <Ranks pairs={d.now.screens} />
        <hr className="adm-rule" />
        <Ranks pairs={d.now.taps} />
      </Card>
    </div>
  )
}

// Does this very phone get the light effects, and if not, why
function Lights() {
  const [r, setR] = useState(lightsReport)
  const [bad, setBad] = useState('')
  useEffect(() => { if (!r.why) lightsTrouble().then(setBad) }, [r])
  return (
    <Card title="Light effects on this phone">
      <p style={{ margin: 0 }}><b>{r.why ? 'Off' : 'On'}</b>{r.why ? `: ${r.why}` : r.fireworks ? ', fireworks too' : r.slow ? ', the 3D fireworks ran slowly and rest for a week' : ', without the 3D fireworks'}</p>
      <p className="note" dir="ltr">{r.facts}</p>
      {bad && <p className="note" dir="ltr">This phone refused: {bad}</p>}
      {(r.slow || /slowly/.test(r.why)) && <button className="btn-plain" style={{ marginTop: 10 }} onClick={() => { forgive(); setR(lightsReport()) }}>Try them again</button>}
    </Card>
  )
}

function Tile({ k, label }) {
  return <div className="adm-tile"><b>{k}</b><span>{label}</span></div>
}

function Card({ title, right, children }) {
  return (
    <section className="group adm-card">
      <div className="adm-head"><h3>{title}</h3>{right}</div>
      {children}
    </section>
  )
}

function Funnel({ steps }) {
  return (
    <div className="adm-funnel" role="table">
      {steps.map(s => (
        <div key={s.step} className="adm-frow" role="row" title={`${s.step}: ${s.users} of ${s.of}`}>
          <span role="cell">{s.step}</span>
          <span className="adm-bar" role="cell"><i style={{ width: `${(s.rate || 0) * 100}%` }} /></span>
          <span role="cell" className="adm-num">{pct(s.rate)} <small>{s.users}/{s.of}</small></span>
        </div>
      ))}
    </div>
  )
}

function Usage({ rows, redesign }) {
  const W = 320, H = 120, pad = 18
  const max = Math.max(1, ...rows.map(r => r.active), ...rows.map(r => r.new))
  const bw = (W - pad) / rows.length
  const y = v => H - 16 - (v / max) * (H - 28)
  const line = rows.map((r, i) => `${i ? 'L' : 'M'}${pad + i * bw + bw / 2},${y(r.new)}`).join('')
  const ri = rows.findIndex(r => r.day >= redesign)
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="adm-svg" role="img" aria-label="Daily active and new users">
        <line x1={pad} x2={W} y1={y(max)} y2={y(max)} className="adm-grid" />
        <text x={0} y={y(max) + 3} className="adm-axis">{max}</text>
        <line x1={pad} x2={W} y1={y(0)} y2={y(0)} className="adm-grid" />
        {rows.map((r, i) => (
          <g key={r.day}>
            <rect x={pad + i * bw + 1} y={y(r.active)} width={bw - 2} height={Math.max(0, y(0) - y(r.active))} rx="2" className="adm-fill" />
            <rect x={pad + i * bw} y={0} width={bw} height={H - 16} fill="transparent"><title>{`${r.day}: ${r.active} active, ${r.new} new`}</title></rect>
          </g>
        ))}
        <path d={line} className="adm-line" />
        {ri > 0 && <line x1={pad + ri * bw} x2={pad + ri * bw} y1={6} y2={y(0)} className="adm-mark" />}
        <text x={pad} y={H - 3} className="adm-axis">{short(rows[0].day)}</text>
        <text x={W} y={H - 3} textAnchor="end" className="adm-axis">{short(rows[rows.length - 1].day)}</text>
      </svg>
      <div className="adm-legend"><span><i className="adm-key fill" />active</span><span><i className="adm-key line" />new</span>
        {ri > 0 && <span><i className="adm-key mark" />redesign</span>}</div>
    </>
  )
}

function Cohorts({ rows }) {
  if (!rows.length) return <div className="adm-hint">No users yet.</div>
  const n = Math.max(...rows.map(r => r.weeks.length))
  return (
    <div className="adm-scroll">
      <table className="adm-cohorts">
        <thead><tr><th>week of</th><th>n</th>{Array.from({ length: n }, (_, i) => <th key={i}>{i}</th>)}</tr></thead>
        <tbody>{rows.map(r => (
          <tr key={r.week} className={r.after_redesign ? 'is-after' : ''}>
            <th>{short(r.week)}</th><td className="adm-hint">{r.size}</td>
            {Array.from({ length: n }, (_, i) => {
              const c = r.weeks[i]
              if (!c || c.rate == null) return <td key={i} />
              return <td key={i} title={`${c.users} of ${c.of}`}
                style={{ background: `color-mix(in srgb, var(--accent) ${Math.round(c.rate * 85)}%, transparent)`,
                         color: c.rate > 0.55 ? 'var(--accent-text)' : undefined }}>{pct(c.rate)}</td>
            })}
          </tr>))}</tbody>
      </table>
    </div>
  )
}

function Survival({ s }) {
  const W = 320, H = 130, L = 26, B = 16
  const maxT = Math.max(7, ...s.all.map(p => p.day))
  const x = t => L + (t / maxT) * (W - L - 4)
  const y = v => 6 + (1 - v) * (H - B - 6)
  const step = pts => pts.length ? pts.reduce((d, p, i) => d + (i ? `H${x(p.day)}V${y(p.s)}` : `M${x(0)},${y(p.s)}`), '') + `H${x(maxT)}` : ''
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="adm-svg" role="img" aria-label="Share of learners still learning by day">
        {[0, 0.5, 1].map(v => <g key={v}><line x1={L} x2={W} y1={y(v)} y2={y(v)} className="adm-grid" />
          <text x={L - 4} y={y(v) + 3} textAnchor="end" className="adm-axis">{v * 100}%</text></g>)}
        {s.n.before > 0 && <path d={step(s.before)} className="adm-step before" />}
        {s.n.after > 0 && <path d={step(s.after)} className="adm-step after" />}
        {s.all.map(p => <circle key={p.day} cx={x(p.day)} cy={y(p.s)} r="6" fill="transparent">
          <title>{`day ${p.day}: ${pct(p.s)} still learning (${p.at_risk} at risk)`}</title></circle>)}
        <text x={L} y={H - 3} className="adm-axis">day 0</text>
        <text x={W} y={H - 3} textAnchor="end" className="adm-axis">day {maxT}</text>
      </svg>
      <div className="adm-legend"><span><i className="adm-key before" />before (n={s.n.before})</span>
        <span><i className="adm-key after" />after (n={s.n.after})</span></div>
    </>
  )
}

function Features({ rows }) {
  return (
    <div className="adm-feats">
      {rows.map(f => {
        const small = f.with.users < 5 || f.without.users < 5
        return (
          <div key={f.key} className={`adm-feat ${small ? 'is-small' : ''}`}
            title={`with: ${f.with.back}/${f.with.users} · without: ${f.without.back}/${f.without.users}${f.p != null ? ` · p=${f.p.toFixed(3)}` : ''}`}>
            <span>{f.label}</span>
            <span className="adm-num">{pct(f.with.rate)} <small>vs {pct(f.without.rate)}</small></span>
            <b className={f.lift > 0 ? 'up' : f.lift < 0 ? 'down' : ''}>
              {f.lift == null ? '–' : `${f.lift > 0 ? '+' : ''}${Math.round(f.lift * 100)}`}</b>
          </div>
        )
      })}
    </div>
  )
}

function Ranks({ pairs }) {
  if (!pairs?.length) return <div className="adm-hint">Nothing yet.</div>
  const max = Math.max(...pairs.map(p => p[1]))
  return pairs.map(([name, k]) => (
    <div key={name} className="adm-frow" title={`${name}: ${k}`}>
      <span className="adm-ellipsis">{name || '?'}</span>
      <span className="adm-bar"><i style={{ width: `${(k / max) * 100}%` }} /></span>
      <span className="adm-num">{k}</span>
    </div>
  ))
}
