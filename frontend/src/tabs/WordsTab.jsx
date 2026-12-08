import { useState, useEffect, useRef } from 'react'
import { api } from '../api'
import { LEVELS, levelLabel, Example, LevelTag, Seg } from '../levels'
import { useT, meaningOf, exampleOf } from '../i18n'
import Icon from '../Icon'
import { CatFace } from '../quiz/Cat'

const PAGE_SIZE = 50
const FILTERS = [...LEVELS, 'MY']

function WordRow({ w, open, onToggle }) {
  const [inReviews, setInReviews] = useState(w.in_reviews)
  const { t, lang, fa, serverMsg } = useT()
  function addToReviews(e) {
    e.stopPropagation()
    setInReviews(true)   // show it added now; undo if the server says no
    api.addReview(w.id).catch(err => { setInReviews(false); alert(serverMsg(err.message)) })
  }
  return (
    <div className="row" onClick={onToggle} style={{ flexDirection: 'column', alignItems: 'stretch', cursor: 'pointer' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <bdi className="jp" style={{ fontSize: 19, fontWeight: 600 }}>{w.kanji}</bdi>
          {w.reading && <bdi className="jp muted" style={{ fontSize: 14, marginInlineStart: 8 }}>{w.reading}</bdi>}
        </div>
        <div className="muted clip" style={{ fontSize: 14, textAlign: 'end', maxWidth: '45%', minWidth: 0,
          whiteSpace: open ? 'normal' : 'nowrap' }}>
          {meaningOf(w, lang)}
        </div>
      </div>
      {open && (
        <div style={{ marginTop: 10 }}>
          {w.hint && !fa && <p className="row-sub">{w.hint}</p>}
          {w.example_jp && (
            <>
              <p className="example-jp" dir="ltr" style={{ fontSize: 16 }}><Example text={w.example_jp} target={w.example_target} /></p>
              <p className="example-en" dir="auto">{exampleOf(w, lang)}</p>
            </>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
            <span className="row-sub"><LevelTag level={w.level} />{w.topic_en ? `  ${w.topic_ja ? (fa ? w.topic_ja : `${w.topic_ja}（${w.topic_en}）`) : w.topic_en}` : ''}</span>
            <button className={`pill ${inReviews ? 'is-done' : ''}`} onClick={addToReviews} disabled={inReviews}>
              <Icon name={inReviews ? 'check' : 'plus'} size={16} stroke={2.6} />
              {inReviews ? t('inReviews') : t('addToReviews')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function WordsTab() {
  const [words,   setWords]   = useState([])
  const [total,   setTotal]   = useState(0)
  const [loading, setLoading] = useState(true)
  const [more,    setMore]    = useState(false)
  const [level,   setLevel]   = useState(null)
  const [topics,  setTopics]  = useState([])
  const [topic,   setTopic]   = useState(null)
  const [search,  setSearch]  = useState('')
  const [openId,  setOpenId]  = useState(null)
  const [error,   setError]   = useState(null)
  const debounce = useRef(null)
  const reqId    = useRef(0)
  const { t, fa, serverMsg } = useT()

  useEffect(() => {
    setTopic(null); setTopics([])
    if (!level || level === 'MY') return
    api.topics(level).then(d => setTopics(d.topics)).catch(() => {})
  }, [level])

  async function load(offset = 0) {
    const id = ++reqId.current
    offset === 0 ? setLoading(true) : setMore(true)
    try {
      const data = await api.words({ level, topic, search, limit: PAGE_SIZE, offset })
      if (id !== reqId.current) return
      setWords(prev => offset === 0 ? data.words : [...prev, ...data.words])
      setTotal(data.total); setError(null)
    } catch (e) { if (id === reqId.current) setError(serverMsg(e.message)) }
    finally { if (id === reqId.current) { setLoading(false); setMore(false) } }
  }

  useEffect(() => {
    clearTimeout(debounce.current)
    debounce.current = setTimeout(() => { setOpenId(null); load(0) }, 250)
  }, [level, topic, search])

  return (
    <div className="screen">
      <div className="searchbox">
        <Icon name="search" size={20} />
        <input className="search" type="search" placeholder={t('searchPh')} dir="auto"
          value={search} onChange={e => setSearch(e.target.value)} autoCorrect="off" spellCheck={false}
          aria-label={t('searchLabel')} />
      </div>

      <div style={{ marginTop: 12 }}>
        <Seg scroll options={FILTERS} value={level} onChange={setLevel} label={l => levelLabel(l, t)} />
      </div>

      {topics.length > 0 && (
        <div className="group" style={{ marginTop: 12 }}>
          <label className="row">
            <div className="row-main"><div className="row-title">{t('topic')}</div></div>
            <select value={topic ?? ''} onChange={e => setTopic(e.target.value === '' ? null : Number(e.target.value))}>
              <option value="">{t('anyTopic')}</option>
              {topics.map(tp => <option key={tp.topic_no} value={tp.topic_no}>{fa ? tp.topic_ja : `${tp.topic_ja}（${tp.topic_en}）`}</option>)}
            </select>
          </label>
        </div>
      )}

      <p className="group-title">{loading ? t('loading') : error ? t('wordsFailed', error) : t('wordCount', total)}</p>

      {!loading && !error && words.length === 0 && (
        <div className="empty">
          <CatFace mood="unsure" size={110} />
          {level === 'MY' ? t('noMyWords') : t('noMatch')}
        </div>
      )}

      {words.length > 0 && (
        <div className="group">
          {words.map(w => (
            <WordRow key={w.id} w={w} open={openId === w.id} onToggle={() => { if (openId !== w.id && w.example_jp) api.event('example'); setOpenId(openId === w.id ? null : w.id) }} />
          ))}
        </div>
      )}

      {words.length < total && !loading && (
        <button className="btn-plain" style={{ marginTop: 12 }} onClick={() => load(words.length)} disabled={more}>
          {more ? t('loading') : t('showMore', total - words.length)}
        </button>
      )}
    </div>
  )
}
