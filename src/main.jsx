import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'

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

import { I18nProvider } from './i18n/I18n'
import { AppProvider } from './state/App'
import App from './App'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <AppProvider>
          <App />
        </AppProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>
)
