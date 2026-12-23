// Where a sentence is from: Tatoeba (its author must be named), an old book, or us.
import { useT } from '../i18n'
import { GS } from './strings'
import './grammar.css'

const own = (x, lang) => (lang === 'fa' ? x.fa : x.en)

export default function Source({ x }) {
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
