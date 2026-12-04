// Results: score, a time-per-question chart, and a review of every answer with explanations.
import { useState, useRef } from 'react'
import { Example, Seg, Fa } from '../levels'

const secs = ms => (ms / 1000).toFixed(ms < 10000 ? 1 : 0)

// What the question showed, for the review list
function Asked({ card }) {
  if (card.mode === 'reverse') return <span style={{ fontSize: 17, fontWeight: 600 }}>{card.english}</span>
  if (card.mode === 'cloze') return <span className="jp" style={{ fontSize: 18 }}>{card.sentence}</span>
  return <span className="jp">{card.kanji}</span>
}

// Column chart: seconds per question. Blue = right, orange = wrong, hatched = out of time.
function TimeChart({ history, limit, onPick }) {
  const [tip, setTip] = useState(null)
  const wrap = useRef(null)
  const n = history.length
  const W = 340, H = 150, padL = 30, padB = 22, padT = 8
  const maxS = Math.max(limit || 0, ...history.map(h => h.ms / 1000), 5)
  const top = Math.ceil(maxS / 5) * 5
  const plotW = W - padL, plotH = H - padB - padT
  const slot = plotW / n
  const bw = Math.min(24, slot - 2)            // ≤24px, 2px air between bars
  const y = s => padT + plotH - (s / top) * plotH
  const ticks = [0, top / 2, top]

  function show(h, i, e) {
    const box = wrap.current.getBoundingClientRect()
    const r = e.currentTarget.getBoundingClientRect()
    setTip({ x: r.left - box.left + r.width / 2, y: r.top - box.top, h, i })
  }

  return (
    <div className="chart" ref={wrap} style={{ position: 'relative' }} onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`Seconds per question for ${n} questions`}>
        <defs>
          <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="var(--wrong)" opacity=".35" />
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--wrong)" strokeWidth="2.5" />
          </pattern>
        </defs>
        {ticks.map(t => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={padL - 6} y={y(t) + 4} textAnchor="end">{t}s</text>
          </g>
        ))}
        {limit > 0 && limit < top + 0.01 && (
          <g>
            <line x1={padL} x2={W} y1={y(limit)} y2={y(limit)} stroke="var(--hint)" strokeWidth="1" />
            <text x={W} y={y(limit) - 4} textAnchor="end">limit {limit}s</text>
          </g>
        )}
        {history.map((h, i) => {
          const s = h.timed_out ? limit : h.ms / 1000
          const x = padL + i * slot + (slot - bw) / 2
          const top_ = y(s), base = y(0), hgt = Math.max(2, base - top_), r = Math.min(4, hgt / 2, bw / 2)
          const fill = h.timed_out ? 'url(#hatch)' : h.correct ? 'var(--right)' : 'var(--wrong)'
          // rounded data-end, square at the baseline
          const d = `M${x},${base} V${base - hgt + r} Q${x},${base - hgt} ${x + r},${base - hgt} H${x + bw - r} Q${x + bw},${base - hgt} ${x + bw},${base - hgt + r} V${base} Z`
          return (
            <g key={i}>
              <path d={d} fill={fill} />
              {(n <= 12 || (i + 1) % 5 === 0 || i === 0) && (
                <text x={x + bw / 2} y={H - 6} textAnchor="middle">{i + 1}</text>
              )}
              {/* bigger hit target than the mark */}
              <rect className="bar-hit" x={padL + i * slot} y={padT} width={slot} height={plotH + padB}
                onMouseEnter={e => show(h, i, e)} onClick={e => { show(h, i, e); onPick(i) }}
                tabIndex={0} onFocus={e => show(h, i, e)} onBlur={() => setTip(null)}
                aria-label={`Question ${i + 1}: ${h.timed_out ? 'out of time' : h.correct ? 'right' : 'wrong'}, ${h.timed_out ? limit : secs(h.ms)} seconds`} />
            </g>
          )
        })}
      </svg>
      {tip && (
        <div className="tip" style={{ left: tip.x, top: tip.y - 6 }}>
          {tip.i + 1}. {tip.h.word.kanji}: {tip.h.timed_out ? 'out of time' : `${tip.h.correct ? 'right' : 'wrong'}, ${secs(tip.h.ms)} s`}
        </div>
      )}
      <div className="legend">
        <span><i style={{ background: 'var(--right)' }} />Right</span>
        <span><i style={{ background: 'var(--wrong)' }} />Wrong</span>
        {history.some(h => h.timed_out) && <span><i style={{ background: 'repeating-linear-gradient(45deg, var(--wrong) 0 2px, transparent 2px 4px)' }} />Out of time</span>}
      </div>
    </div>
  )
}

function ReviewItem({ h, refEl }) {
  const status = h.timed_out ? 'Out of time' : h.correct ? 'Right' : 'Wrong'
  return (
    <div className="review-item" ref={refEl}>
      <div className="review-q">
        <span><span className="muted" style={{ fontSize: 13, marginRight: 8 }}>{h.n}.</span><Asked card={h.card} /></span>
        <span className="row-sub" style={{ whiteSpace: 'nowrap', color: h.correct ? 'var(--hint)' : 'var(--text)', fontWeight: h.correct ? 400 : 600 }}>
          {status}{!h.timed_out && h.ms ? `, ${secs(h.ms)} s` : ''}
        </span>
      </div>
      <p className="row-sub" style={{ margin: '2px 0 8px' }}>
        {h.word.reading ? `${h.word.reading}: ` : ''}{h.word.english}
        {h.word.persian && <><br /><Fa text={h.word.persian} /></>}
      </p>
      <div className="review-opts">
        {h.choices.map(c => {
          const picked = !c.correct && c.text === h.picked
          return (
            <div key={c.text} className={`review-opt ${c.correct ? 'is-right' : ''} ${picked ? 'is-picked' : ''}`}>
              {h.card.mode === 'persian' ? <Fa text={c.text} />
                : <span className={h.card.mode === 'meaning' ? '' : 'jp'}>{c.text}</span>}
              {c.correct && <span className="tag">correct answer{h.picked === c.text ? ', your answer' : ''}</span>}
              {picked && <span className="tag">your answer</span>}
              {!c.correct && c.why && <div className="why">{c.why}</div>}
            </div>
          )
        })}
      </div>
      {h.word.example_jp && (
        <p className="example-en" style={{ marginTop: 6 }}>
          <span className="jp" style={{ color: 'var(--text)', fontSize: 15 }}><Example text={h.word.example_jp} target={h.word.example_target} /></span>
          <br />{h.word.example_en}
        </p>
      )}
    </div>
  )
}

export default function QuizEnd({ summary, onAgain, onReset }) {
  const s = summary
  const hist = s.history || []
  const mistakes = hist.filter(h => !h.correct)
  const [show, setShow] = useState(mistakes.length ? 'Mistakes' : 'All')
  const refs = useRef([])
  const list = show === 'Mistakes' ? mistakes : hist

  const verdict = s.pct >= 80 ? 'Very good.' : s.pct >= 60 ? 'Not bad. Keep going.' : 'These need more practice.'
  const pace = []
  if (s.avg_ms) pace.push(`${secs(s.avg_ms)} s per question on average`)
  if (s.timed_out) pace.push(`${s.timed_out} ran out of time`)
  const cov = s.coverage

  function jumpTo(i) {
    if (show === 'Mistakes' && hist[i].correct) setShow('All')
    setTimeout(() => refs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  return (
    <div className="screen">
      <div className="score">
        <b>{s.correct}</b><span>of {s.total} right ({s.pct}%)</span>
        <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>{verdict}{pace.length ? ` ${pace.join(', ')}.` : ''}</p>
        {cov && cov.total > 0 && (
          <div style={{ maxWidth: 260, margin: '12px auto 0' }}>
            <div className="bar" role="img" aria-label={`${cov.seen} of ${cov.total} words met`}>
              <span style={{ width: `${(cov.seen / cov.total) * 100}%`, background: 'var(--right)' }} />
            </div>
            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
              {cov.seen >= cov.total ? `You've met every word in this set (${cov.total.toLocaleString()}).`
                : `${cov.seen.toLocaleString()} of ${cov.total.toLocaleString()} words met. ${(cov.total - cov.seen).toLocaleString()} to go.`}
            </p>
          </div>
        )}
      </div>

      {hist.length > 0 && (
        <div className="group chart-wrap" style={{ marginTop: 10 }}>
          <div className="chart-title">Time per question</div>
          <div className="chart-sub">Tap a bar to see that question below.</div>
          <TimeChart history={hist} limit={s.time_limit} onPick={jumpTo} />
        </div>
      )}

      <div className="stack" style={{ marginTop: 16 }}>
        <button className="btn" onClick={onAgain}>Same quiz again</button>
        <button className="btn-plain" onClick={onReset}>Change settings</button>
      </div>

      {hist.length > 0 && (
        <>
          <h2 className="group-title" style={{ marginTop: 28 }}>Review</h2>
          <Seg options={['Mistakes', 'All']} value={show} onChange={setShow}
            label={o => o === 'Mistakes' ? `Mistakes (${mistakes.length})` : `All (${hist.length})`} />
          {list.length ? (
            <div className="group" style={{ marginTop: 12 }}>
              {list.map(h => <ReviewItem key={h.n} h={h} refEl={el => (refs.current[h.n - 1] = el)} />)}
            </div>
          ) : (
            <p className="empty">No mistakes. Every answer was right.</p>
          )}
          <p className="note">Words you missed come up more often in your next quizzes.</p>
        </>
      )}
    </div>
  )
}
