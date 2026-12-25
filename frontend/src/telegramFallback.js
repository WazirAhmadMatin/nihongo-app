// telegram.org is blocked in some countries, and then Telegram's own script (index.html) never loads inside
// a Telegram that works through a proxy. Without it nobody could sign in or go back. This stands in for
// the few parts the app can't do without; everything else is asked for with ?. and is simply left out.
// Imported first in main.jsx: index.html's defer script has loaded or failed by then.
const KEPT = '__telegram__initParams'               // the name Telegram's script uses for the same thing

function launchParams() {
  const params = Object.fromEntries(new URLSearchParams(location.hash.replace(/^#([^?=&]*\?)?/, '')))
  try {
    // After a reload the address no longer has the sign-in data
    const all = { ...JSON.parse(sessionStorage.getItem(KEPT) || '{}'), ...params }
    sessionStorage.setItem(KEPT, JSON.stringify(all))
    return all
  } catch { return params }                        // storage off
}

function unsafe(initData) {
  const out = Object.fromEntries(new URLSearchParams(initData))
  try { out.user = JSON.parse(out.user) } catch { delete out.user }
  return out
}

function build(initData) {
  const post = (type, data = '') => {
    try { window.TelegramWebviewProxy?.postEvent(type, JSON.stringify(data)) } catch { /* not a phone app */ }
  }
  const backs = new Set()
  const receiveEvent = type => { if (type === 'back_button_pressed') [...backs].forEach(f => f()) }
  const backButton = is_visible => post('web_app_setup_back_button', { is_visible })
  window.Telegram = {
    WebView: { receiveEvent },
    WebApp: {
      initData,
      initDataUnsafe: unsafe(initData),
      colorScheme: document.documentElement.getAttribute('data-theme') || 'light',      // set in index.html
      ready: () => post('web_app_ready'),
      expand: () => post('web_app_expand'),
      openLink: url => post('web_app_open_link', { url }),
      openTelegramLink: url => post('web_app_open_tg_link', { path_full: url.replace(/^https:\/\/t\.me/, '') }),
      BackButton: {
        show: () => backButton(true),
        hide: () => backButton(false),
        onClick: f => backs.add(f),
        offClick: f => backs.delete(f),
      },
    },
  }
  window.TelegramGameProxy = { receiveEvent }      // the name older Telegram apps call
}

export const scriptMissing = !window.Telegram?.WebApp
if (scriptMissing) {
  const { tgWebAppData } = launchParams()
  if (tgWebAppData) build(tgWebAppData)            // an ordinary browser has none: nothing to stand in for
}
