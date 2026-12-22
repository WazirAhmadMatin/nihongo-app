// A point's sentences from easy to hard, each with where it is from: Tatoeba (its author must be named), an old
// book, or us. Used in a lesson and on the grammar page. Content: data/grammar/examples.
import { useT } from '../i18n'
import Jp from './Jp'
import { GS } from './strings'
import './grammar.css'

const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)

export function Source({ x }) {
  const { lang } = useT()
  if (x.site === 'own') return <span className="g-source">{(GS[lang] || GS.en).ours}</span>
  if (x.site === 'aozora') return <cite className="g-source"><bdi className="jp" lang="ja">{x.jp}</bdi> · <bdi>{own(x, lang)}</bdi></cite>
  const url = `https://tatoeba.org/en/sentences/show/${x.id}`
  function open(e) {
    const tg = window.Telegram?.WebApp
    if (tg?.initData && tg.openLink) { e.preventDefault(); tg.openLink(url) }
  }
  return <a className="g-source" href={url} target="_blank" rel="noreferrer" onClick={open}><bdi>Tatoeba · {x.author}</bdi></a>
}

const List = ({ items, lang }) => (
  <ul className="g-examples">
    {items.map(x => <li key={x.jp}><Jp segs={x.segs} /><small dir={lang === 'fa' ? 'rtl' : 'ltr'}>{own(x, lang)}</small>
      {x.source && <Source x={x.source} />}</li>)}
  </ul>
)

export default function Examples({ items }) {
  const { lang } = useT()
  const s = GS[lang] || GS.en
  if (!items[0].source) return <List items={items} lang={lang} />        // a level whose sentences are not graded yet
  return <>
    {s.steps.map((name, k) => <section key={k} className={`g-step is-${k}`}>
      <h4><span aria-hidden="true">{[0, 1, 2].map(j => <i key={j} className={j <= k ? 'on' : ''} />)}</span>{name}</h4>
      <List items={items.filter(x => x.step === k)} lang={lang} />
    </section>)}
    <p className="g-credit">{s.realFrom}</p>
  </>
}
