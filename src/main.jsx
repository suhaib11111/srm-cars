import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { BASE } from './lib/asset'

// GitHub Pages demo: a direct link like /srm-cars/demo/staff arrives as /srm-cars/demo/?p=/srm-cars/demo/staff – put it back
try {
  const p = new URLSearchParams(window.location.search).get('p')
  if (p && BASE && p.startsWith(BASE + '/')) window.history.replaceState(null, '', p)
} catch { /* ignore */ }

// Fonts are bundled with the app (no Google request): Urbanist for Latin text,
// Noto Sans Arabic for Kurdish, Arabic and Persian. Only the weights the design uses;
// each file downloads only when a page needs it.
import '@fontsource/urbanist/500.css'
import '@fontsource/urbanist/600.css'
import '@fontsource/urbanist/700.css'
import '@fontsource/urbanist/800.css'
import '@fontsource/noto-sans-arabic/500.css'
import '@fontsource/noto-sans-arabic/600.css'
import '@fontsource/noto-sans-arabic/700.css'
import '@fontsource/noto-sans-arabic/800.css'
import './styles/theme.css'
import './styles/global.css'
import './styles/screens.css'
import './lib/imageFade'

import { I18nProvider, loadLang, savedLang } from './i18n/I18n'
import { AppProvider } from './state/App'
import App from './App'
import { applyTheme } from './lib/theme'
import MotionRoot from './components/MotionRoot'

applyTheme()

// Hide the logo loading screen once the app is on screen (shown at least ~0.9 s so it doesn't flash)
function hideSplash() {
  const el = document.getElementById('splash')
  if (!el) return
  const wait = Math.max(0, 900 - performance.now())
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500) }, wait)
}
requestAnimationFrame(() => requestAnimationFrame(hideSplash))

// Only the language this device uses is downloaded; the app starts once its words are here
loadLang(savedLang()).catch(() => {}).then(() => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={BASE || undefined}>
      <I18nProvider>
        <AppProvider>
          <MotionRoot><App /></MotionRoot>
        </AppProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>
))
