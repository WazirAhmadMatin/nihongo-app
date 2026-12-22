// Results: a random cat GIF (or the drawn cat) that reacts to the score, then a closed "Result analysis" section
// (score tiles, time-per-question chart, one compact row per answer) that opens on tap.
import { useState, useRef, useEffect } from 'react'
import { Example, Seg } from '../levels'
import { rescueTask } from '../badges/RescueCard'
import { OutOfHearts } from './Hearts'
import { Art } from '../art'
import { useT, meaningOf, exampleOf } from '../i18n'
import ResultCat from './ResultCat'
import { Confetti, CountUp } from './Reveal'
import { music } from '../music'
import { api } from '../api'
import { timerMode } from '../badges/badges'
import { PAW_FROM } from '../paw'
import CatSprite from '../CatSprite'
import WordVoice from '../WordVoice'
import AnimeButton from '../AnimeLines'
import { wordLink } from '../lookup'
import Icon from '../Icon'
import ResultTicket from './ResultTicket'
import { navigate } from '../hooks/useTelegram'
import Jp from '../grammar/Jp'
import '../grammar/grammar.css'

// What the quiz paid in paw points: score, then the bonus (or cut) for its length and timer
function PawEarned({ paw, total, secs, pct, have, refillCost, stopped }) {
  const { t, num, lang } = useT()
  const sign = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + num(Math.abs(n))
  if (!paw) return (
    <div className="paw-earned is-none rv" style={{ '--d': '.95s' }} role="status">
      <CatSprite name="oops" once size={76} />
      <div><b>{stopped ? t('pawStopped') : t('pawNone', PAW_FROM)}</b><span>{t('pawNoneSub')}</span></div>
    </div>
  )
  return (
    <div className="paw-earned rv" style={{ '--d': '.95s' }} role="status">
      <CatSprite name={pct >= 80 ? 'dance' : 'jump'} size={76} />
      <div>
        <b><Art id="icon_paw" size={22} />{t('plusPaw', num(paw.points))}</b>
        <ul className="paw-math">
          <li><span>{t('pawScore', num(pct))}</span><i>{num(paw.base)}</i></li>
          <li><span>{t('nQuestions', total)}</span><i>{sign(paw.length)}</i></li>
          <li><span>{timerMode(secs, lang).name}</span><i>{sign(paw.speed)}</i></li>
        </ul>
        {have != null && <span className="paw-have">{t('pawHave', num(have), num(refillCost))}</span>}
      </div>
    </div>
  )
}

const secs = ms => Math.max(1, Math.round(ms / 1000))        // whole seconds, never a fraction

// What the question showed, for the review list
function Asked({ card }) {
  if (card.mode === 'reverse') return <span style={{ fontSize: 17, fontWeight: 600 }}>{card.meaning ?? card.english}</span>
  if (card.mode === 'cloze') return <span className="jp" dir="ltr" style={{ fontSize: 18 }}>{card.sentence}</span>
  if (card.mode === 'grammar') return <Jp segs={card.segs} blank />
  return <span className="jp" lang="ja" dir="ltr">{card.kanji}</span>
}

// Column chart: seconds per question. Blue = right, orange = wrong, hatched = out of time.
function TimeChart({ history, limit, onPick }) {
  const { t, num } = useT()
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
      <svg viewBox={`0 0 ${W} ${H}`} role="img" direction="ltr"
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
            <text x={padL - 6} y={y(t) + 4} textAnchor="end">{num(t)}</text>
          </g>
        ))}
        {limit > 0 && limit < top + 0.01 && (
          <g>
            <line x1={padL} x2={W} y1={y(limit)} y2={y(limit)} stroke="var(--hint)" strokeWidth="1" />
            <text x={W} y={y(limit) - 4} textAnchor="end">{t('limitS', limit)}</text>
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
                <text x={x + bw / 2} y={H - 6} textAnchor="middle">{num(i + 1)}</text>
              )}
              {/* bigger hit target than the mark */}
              <rect className="bar-hit" x={padL + i * slot} y={padT} width={slot} height={plotH + padB}
                onMouseEnter={e => show(h, i, e)} onClick={e => { show(h, i, e); onPick(i) }}
                tabIndex={0} onFocus={e => show(h, i, e)} onBlur={() => setTip(null)}
                aria-label={`${num(i + 1)}: ${h.timed_out ? t('outOfTime') : h.correct ? t('rightL') : t('wrongL')}, ${t('secs', h.timed_out ? limit : Number(secs(h.ms)))}`} />
            </g>
          )
        })}
      </svg>
      {tip && (
        <div className="tip" style={{ left: tip.x, top: tip.y - 6 }}>
          {num(tip.i + 1)}. <bdi className="jp">{tip.h.word.kanji}</bdi>: {tip.h.timed_out ? t('outOfTime') : `${tip.h.correct ? t('rightL') : t('wrongL')}, ${t('secs', Number(secs(tip.h.ms)))}`}
        </div>
      )}
      <div className="legend">
        <span><i style={{ background: 'var(--right)' }} />{t('rightL')}</span>
        <span><i style={{ background: 'var(--wrong)' }} />{t('wrongL')}</span>
        {history.some(h => h.timed_out) && <span><i style={{ background: 'repeating-linear-gradient(45deg, var(--wrong) 0 2px, transparent 2px 4px)' }} />{t('outOfTime')}</span>}
      </div>
    </div>
  )
}

// One answer as a compact row: the word, what you picked, the time.
// Tap it to see every option with why it was wrong, and the example sentence.
function AnswerRow({ h, refEl, open, onToggle }) {
  const { t, lang } = useT()
  const state = h.timed_out ? 'late' : h.correct ? 'right' : 'wrong'
  const jpOpt = !['meaning', 'grammar_meaning'].includes(h.card.mode)
  const isGrammar = h.word.kind === 'grammar'
  return (
    <div className={`ans ans-${state} ${open ? 'is-open' : ''}`} ref={refEl}>
      <button className="ans-head" aria-expanded={open} onClick={onToggle}>
        <span className="ans-mark" aria-label={state === 'late' ? t('outOfTime') : state === 'right' ? t('rightL') : t('wrongL')}>
          {state === 'right' ? '✓' : state === 'late' ? '⏱' : '✕'}
        </span>
        <span className="ans-main">
          <span className="ans-word"><Asked card={h.card} /></span>
          {/* the right answer, in full */}
          <span className="ans-sub">
            {h.card.mode === 'grammar' ? <><bdi className="jp">{h.word.kanji}</bdi>{' · '}{meaningOf(h.word, lang)}</>
              : h.card.mode === 'reverse' ? (
              <><bdi className="jp">{h.word.kanji}</bdi>{h.word.reading && h.word.reading !== h.word.kanji && <>{' · '}<bdi className="jp">{h.word.reading}</bdi></>}</>
            ) : (
              <>{h.word.reading && h.word.reading !== h.word.kanji && <><bdi className="jp">{h.word.reading}</bdi>{' · '}</>}{meaningOf(h.word, lang)}</>
            )}
          </span>
          {!h.correct && (
            <span className="ans-picked">
              {h.timed_out ? t('noAnswer') : <>{t('youPicked')} <s><bdi className={jpOpt ? 'jp' : ''}>{h.picked}</bdi></s></>}
            </span>
          )}
        </span>
        <span className="ans-time">{h.timed_out ? '' : t('secs', Number(secs(h.ms)))}</span>
        <svg className="chev" width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <div className="ans-more">
          <div className="ans-voice">{!isGrammar && <><WordVoice word={h.word} label={t('listen')} /><AnimeButton word={h.word} /></>}
            <button type="button" className="word-voice is-pill" aria-label={t('moreLabel')} {...wordLink(h.word)}>
              <Icon name="book" size={18} /><span>{t('moreBtn')}</span></button></div>
          <ul className="ans-opts">
            {h.choices.map(c => {
              const picked = c.text === h.picked
              return (
                <li key={c.text} className={c.correct ? 'is-right' : picked ? 'is-picked' : ''}>
                  <bdi className={jpOpt ? 'jp' : ''}>{c.text}</bdi>
                  {c.correct && <span className="tag">{picked ? t('correctYours') : t('correctAnswer')}</span>}
                  {!c.correct && picked && <span className="tag">{t('yourAnswer')}</span>}
                  {!c.correct && c.why && <div className="why">{c.why}</div>}
                </li>
              )
            })}
          </ul>
          {h.word.example_jp && (
            <div className="ans-ex">
              <p className="jp ex-line" dir="ltr"><Example text={h.word.example_jp} target={h.word.example_target} />
                <WordVoice word={h.word} part="sentence" label={t('listenSentence')} /></p>
              <p dir="auto">{exampleOf(h.word, lang)}</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// What was missed, right on the results: see it once more, hear it. Missed items are in tomorrow's
// flashcards already (the server says which: `back`); the button adds the few that didn't fit.
function ToRemember({ words }) {
  const { t, lang } = useT()
  const [added, setAdded] = useState(null)          // null | 'busy' | 'done'
  const seen = new Set()
  const all = words.filter(h => !seen.has(h.word.id) && seen.add(h.word.id))
  const list = all.slice(0, 6)
  const back = all.filter(h => h.back).length
  const left = list.filter(h => !h.back && h.word.kind !== 'grammar')
  async function addAll() {
    setAdded('busy')
    await Promise.all(left.map(h => api.addReview(h.word.id, true).catch(() => null)))   // due tomorrow: today stays done
    setAdded('done')
    api.event('quiz_add_cards')
  }
  return (
    <section className="remember rv" style={{ '--d': '.8s' }}>
      <h3 className="remember-title">{t(list.some(h => h.word.kind === 'grammar') ? 'toRememberAll' : 'toRemember')}</h3>
      <ul>
        {list.map(h => (
          <li key={h.word.id}>
            <span className="remember-w" {...wordLink(h.word)}>
              <span className="remember-jp jp" lang="ja" dir="ltr">{h.word.kanji}</span>
              {h.word.reading && h.word.reading !== h.word.kanji && <span className="remember-read jp" lang="ja" dir="ltr">{h.word.reading}</span>}
            </span>
            <span className="remember-mean" dir="auto">{meaningOf(h.word, lang)}</span>
            {h.word.kind !== 'grammar' && <WordVoice word={h.word} label={t('listen')} />}
          </li>
        ))}
      </ul>
      {back > 0 && <p className="remember-added">{t('missedTomorrow', back)}</p>}
      {left.length === 0 ? null : added === 'done' ? <p className="remember-added" role="status">{t('addedCards')}</p>
        : <button className="btn-plain remember-add" disabled={added === 'busy'} onClick={addAll}>{t('addAllCards', left.length)}</button>}
    </section>
  )
}

// Share the score in Telegram: a message with a link to the bot (its preview shows the cat)
async function shareScore(s, t) {
  let name = null
  try { name = (await api.botInfo()).username } catch { /* no bot name: the app's address */ }
  const link = name ? `https://t.me/${name}` : window.location.origin
  const text = t('shareText', s.correct, s.total, s.pct)
  const tg = window.Telegram?.WebApp
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`
  if (tg?.initData && tg.openTelegramLink) tg.openTelegramLink(url)
  else if (navigator.share) navigator.share({ text, url: link }).catch(() => {})
  else window.open(url, '_blank', 'noopener')
  api.event('share')
}

export default function QuizEnd({ summary, rewards, paw, pawTotal, onAgain, onReset, onRescueNext, onHome, trial = false, test = null, outOfHearts = null, onRefilled, hearts = null, level = null, planDone = false }) {
  const s = summary
  const { t, num, lang } = useT()
  const of = n => (lang === 'fa' ? ` از ${num(n)}` : `/${num(n)}`)   // the small half of "8/10"
  const hist = s.history || []
  const mistakes = hist.filter(h => !h.correct)
  const [show, setShow] = useState(mistakes.length ? 'Mistakes' : 'All')
  const [open, setOpen] = useState(false)
  const [openRow, setOpenRow] = useState(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    const j = setTimeout(() => (s.pct >= 60 ? music.win() : music.lose()), 350)   // jingle with the reveal
    return () => clearTimeout(j)
  }, [])   // the reveal starts at the top, wherever "End quiz" was tapped
  const refs = useRef([])
  const list = show === 'Mistakes' ? mistakes : hist

  // misses on words met for the first time are guesses, not failures: no crying cat for those
  const newMisses = mistakes.filter(h => h.first_time).length
  const mostlyNew = mistakes.length > 0 && newMisses * 2 >= mistakes.length
  const mood = s.pct >= 80 ? 'proud' : s.pct >= 60 || mostlyNew ? 'unsure' : 'cry'
  const caption = s.pct < 60 && mostlyNew ? (s.mode === 'grammar' ? 'cat_unsure' : 'cat_new') : `cat_${mood}`
  const pace = []
  if (s.avg_ms) pace.push(t('avgPace', Number(secs(s.avg_ms))))
  if (s.timed_out) pace.push(t('ranOut', s.timed_out))
  const cov = s.coverage

  function jumpTo(i) {
    if (show === 'Mistakes' && hist[i].correct) setShow('All')
    setOpenRow(i + 1)
    setTimeout(() => refs.current[i]?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  return (
    <div className={`screen reveal ${s.pct >= 60 ? 'is-win' : 'is-lose'}`}>
      {s.pct >= 60 && <Confetti count={s.pct >= 80 ? 48 : 26} />}
      {s.total > 0 && <ResultTicket s={s} hearts={hearts} paw={s.stopped ? null : paw} level={level} onShare={() => shareScore(s, t)} />}
      <div className="reveal-hero is-small">
        <ResultCat win={s.pct >= 60} mood={mood} />
      </div>

      <h2 className="reveal-caption rv-pop" style={{ '--d': '.3s' }}>{t(caption)}</h2>

      <div className="score rv" style={{ '--d': '.45s' }}>
        {/* the ticket above already shows the score; without it (an empty quiz) it goes here */}
        {!(s.total > 0) && <><b><CountUp value={s.correct} delay={500} format={num} /></b><span>{t('ofRight', s.correct, s.total, s.pct)}</span></>}
        {/* the cat's caption above already gives the verdict: here only the pace */}
        {pace.length > 0 && <p className="muted rv" style={{ '--d': '.9s', fontSize: 14, marginTop: 4 }}>{pace.join(lang === 'fa' ? '، ' : ', ')}.</p>}
      </div>

      {mistakes.length > 0 && <ToRemember words={mistakes} />}

      {/* no paw points: the "score 75%" card only helps when it was close */}
      {s.total > 0 && (paw || s.pct >= 50) && <PawEarned paw={s.stopped ? null : paw} stopped={s.stopped} total={s.total} secs={s.time_limit || 0} pct={s.pct}
        have={pawTotal} refillCost={outOfHearts?.refill_cost ?? 100} />}

      {test && (
        <div className={`rescue-note test-note rv ${test.passed ? 'is-pass' : ''}`} style={{ '--d': '.95s' }} role="status">
          <b>{test.passed ? t('testPass', test.level) : t('testFail', num(test.pct), num(test.need))}</b>
          <span>{test.passed ? t('testPassSub') : t('testFailSub')}</span>
        </div>
      )}

      {outOfHearts && <OutOfHearts hearts={outOfHearts} ended onRefilled={onRefilled} />}

      {rewards?.rescue && (
        <div className="rescue-note rv" style={{ '--d': '.95s' }} role="status">
          <b>{t('rescueProgress', rewards.rescue.done, rewards.rescue.need)}</b>
          <span>{rewards.rescue.done >= rewards.rescue.need ? t('rescueReviewsLeft', rewards.rescue.due || 0) : rescueTask(rewards.rescue, t, lang)}</span>
        </div>
      )}

      {/* The next step: the next challenge quiz, then today's reviews (streak rescue); the same quiz
          again otherwise. The Final Trial is once a month, so it isn't offered again. */}
      {planDone && <p className="plan-done-note rv" style={{ '--d': '.98s' }} role="status">{t('planDoneNote')}</p>}
      <div className="stack" style={{ marginTop: 16 }}>
        {!outOfHearts && (rewards?.rescue && rewards.rescue.done < rewards.rescue.need
          ? <button className="btn rv" style={{ '--d': '1s' }} onClick={onRescueNext}>{t('nextChallenge')}</button>
          : rewards?.rescue && rewards.rescue.due > 0
          ? <button className="btn rv" style={{ '--d': '1s' }} onClick={() => navigate('review')}>{t('finishReviews')}</button>
          : planDone && onHome ? <button className="btn rv" style={{ '--d': '1s' }} onClick={onHome}>{t('backHome')}</button>
          : !trial && !rewards?.rescue && <button className="btn rv" style={{ '--d': '1s' }} onClick={onAgain}>{t('sameAgain')}</button>)}
        {!outOfHearts && planDone && onHome && <button className="btn-plain rv" style={{ '--d': '1.04s' }} onClick={onAgain}>{t('sameAgain')}</button>}
        {!outOfHearts && !planDone && <button className="btn-plain rv" style={{ '--d': '1.08s' }} onClick={onReset}>{t('otherQuizzes')}</button>}
        {onHome && !(planDone && !outOfHearts) && <button className="btn-text rv" style={{ '--d': '1.12s' }} onClick={onHome}>{t('backHome')}</button>}
      </div>

      <button className="analysis-toggle rv" style={{ '--d': '1.16s' }} aria-expanded={open} aria-controls="analysis" onClick={() => { if (!open) api.event('analysis'); setOpen(o => !o) }}>
        <span>{t(open ? 'hideAnalysis' : 'showAnalysis')}</span>
        <svg className="chev" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M2 5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>

      {open && (
        <div id="analysis" className="analysis">
          {/* the quiz at a glance */}
          <div className="stat-tiles">
            <div className="stat">
              <b>{num(s.correct)}<small>{of(s.total)}</small></b>
              <span>{t('rightL')}</span>
              <div className="bar"><span style={{ width: `${s.pct}%`, background: 'var(--right)' }} /></div>
            </div>
            <div className="stat">
              <b>{s.avg_ms ? num(Number(secs(s.avg_ms))) : '–'}<small>{t('sUnit')}</small></b>
              <span>{t('avgTime')}</span>
              {s.timed_out > 0 && <em>{t('ranOut', s.timed_out)}</em>}
            </div>
            {cov && cov.total > 0 && (
              <div className="stat">
                <b>{num(cov.seen)}<small>{of(cov.total)}</small></b>
                <span>{t('wordsMetShort')}</span>
                <div className="bar"><span style={{ width: `${(cov.seen / cov.total) * 100}%`, background: 'var(--mint)' }} /></div>
              </div>
            )}
          </div>

          {hist.length > 0 && (
            <div className="group chart-wrap">
              <div className="chart-title">{t('timeChart')}</div>
              <div className="chart-sub">{t('tapBar')}</div>
              <TimeChart history={hist} limit={s.time_limit} onPick={i => { api.event('chart_tap'); jumpTo(i) }} />
            </div>
          )}

          {hist.length > 0 && (
            <>
              <div className="ans-top">
                <h2 className="group-title">{t('review')}</h2>
                <Seg options={['Mistakes', 'All']} value={show} onChange={setShow}
                  label={o => o === 'Mistakes' ? t('mistakes', mistakes.length) : t('allN', hist.length)} />
              </div>
              {list.length ? (
                <div className="group ans-list">
                  {list.map(h => <AnswerRow key={h.n} h={h} open={openRow === h.n}
                    onToggle={() => { if (openRow !== h.n) api.event('explain'); setOpenRow(r => r === h.n ? null : h.n) }}
                    refEl={el => (refs.current[h.n - 1] = el)} />)}
                </div>
              ) : (
                <p className="empty"><CatSprite name="lazy" size={110} />{t('noMistakes')}</p>
              )}
              <p className="note">{t('missedComeBack')}</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}
