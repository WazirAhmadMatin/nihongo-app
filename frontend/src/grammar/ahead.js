// The lesson that comes next, asked for before it is opened, with the first clips it will play
import { api } from '../api'
import { fontsFor } from '../fonts/ahead'
import { warmClips } from './voice'

const FRESH = 60 * 60 * 1000
const waiting = new Map()                                   // lesson id → { answer, at }

export function lessonAhead(id) {
  if (!id || waiting.has(id)) return
  const answer = api.grammarLesson(id)
  waiting.set(id, { answer, at: Date.now() })
  answer.then(L => { fontsFor(L.points[0].practice?.map?.pieces, 600); fontsFor(L.points[0].examples[0], 400); warmClips(firstClips(L)) }, () => waiting.delete(id))
}

// Used once: the next visit asks again, to know how well each point is known by then
export function openLesson(id) {
  const x = waiting.get(id)
  waiting.delete(id)
  if (x && Date.now() - x.at < FRESH) return x.answer.catch(() => api.grammarLesson(id))
  return api.grammarLesson(id).then(L => { warmClips(firstClips(L)); return L })
}

const firstClips = L => (L.paged ? L.points.slice(0, 2).flatMap(p => [p.practice.map.snd, p.examples[0].snd]) : [])
