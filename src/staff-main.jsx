// The staff page (staff.html): its own HTML page for the office iPad / laptop, using the same data as the car menu.
// Hash links (staff.html#/admin/cars) so GitHub Pages never needs to know the page's routes.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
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

import { I18nProvider, loadAllLangs, loadLang, savedLang } from './i18n/I18n'
import { AppProvider } from './state/App'
import { applyTheme } from './lib/theme'
import MotionRoot from './components/MotionRoot'
import StaffApp from './screens/staff/StaffApp'

applyTheme()

// The staff's own language first; the others follow quietly (WhatsApp messages use each customer's language)
loadLang(savedLang()).catch(() => {}).then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <HashRouter>
        <I18nProvider>
          <AppProvider>
            <MotionRoot><StaffApp /></MotionRoot>
          </AppProvider>
        </I18nProvider>
      </HashRouter>
    </StrictMode>
  )
  loadAllLangs()
})
