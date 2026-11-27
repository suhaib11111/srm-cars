// Light / Dark / Auto (follows the phone). Saved on this device.
const KEY = 'srm-theme'

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'light' } catch { return 'light' }
}

export function resolved(t = getTheme()) {
  return t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t
}

export function applyTheme(t = getTheme()) {
  const r = resolved(t)
  document.documentElement.dataset.theme = r
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'dark' ? '#000000' : '#f2f3ee')
}

export function setTheme(t) {
  try { localStorage.setItem(KEY, t) } catch { /* private mode */ }
  applyTheme(t)
  window.dispatchEvent(new Event('srm-theme'))
}

// keep "Auto" in step with the phone
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { if (getTheme() === 'auto') applyTheme('auto') })
