// Where people go and what they tap, for the owner's /admin (POST /track).
// Only screen names and button labels are sent, never anything a user types.
import { BASE, authHeaders } from './api'

let queue = []
let screen = 'home'
let timer = null

function send(keepalive = false) {
  if (!queue.length) return
  const items = queue.splice(0, 40)
  fetch(`${BASE}/track`, {
    method: 'POST', keepalive,
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ items }),
  }).catch(() => {})
  if (queue.length) send(keepalive)
}

function add(name, detail) {
  queue.push({ name, detail: String(detail || '').slice(0, 48) })
  if (queue.length >= 40) send()
  clearTimeout(timer)
  timer = setTimeout(send, 8000)
}

export function trackScreen(name) {
  screen = name || 'home'
  add('screen', screen)
}

export function track(name, detail) { add(name, detail) }

// What a tapped element is called: data-track, its label, or its visible text
function label(el) {
  const t = el.dataset.track || el.getAttribute('aria-label') || el.textContent || ''
  return t.replace(/\s+/g, ' ').trim().slice(0, 28) || el.tagName.toLowerCase()
}

export function startTracking() {
  document.addEventListener('click', e => {
    const el = e.target.closest?.('button, a, [role="tab"], [role="button"]')
    if (el && !el.closest('[data-notrack]')) add('tap', `${screen}: ${label(el)}`)
  }, true)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send(true) })
  window.addEventListener('pagehide', () => send(true))
}
