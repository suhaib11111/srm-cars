import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { CalendarDays, House, Search, UserRound } from 'lucide-react'
import { GlassNavbar } from './components'
import { Loading } from './components/ui'
import { useI18n } from './i18n/I18n'
import { useApp } from './state/App'

import Welcome from './screens/auth/Welcome'
import Login from './screens/auth/Login'
import Verify from './screens/auth/Verify'
import AboutYou from './screens/auth/AboutYou'
import Home from './screens/customer/Home'

const ComponentsPreview = lazy(() => import('./dev/ComponentsPreview'))

/** Signed-in only: otherwise go to Login and come back after */
function RequireAuth() {
  const { session } = useApp()
  const loc = useLocation()
  if (session === undefined) return <div className="screen"><Loading /></div>
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  return <Outlet />
}

/** Tab screens with the floating glass navbar */
function TabsLayout() {
  const { t } = useI18n()
  const tabs = [
    { to: '/home', label: t('Home'), icon: House },
    { to: '/search', label: t('Search'), icon: Search },
    { to: '/bookings', label: t('Bookings'), icon: CalendarDays },
    { to: '/profile', label: t('Profile'), icon: UserRound },
  ]
  return (
    <>
      <Outlet />
      <GlassNavbar tabs={tabs} label={t('Main')} />
    </>
  )
}

export default function App() {
  return (
    <div className="app-shell">
      <Suspense fallback={<div className="screen"><Loading /></div>}>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/dev/components" element={<ComponentsPreview />} />

          <Route element={<TabsLayout />}>
            <Route path="/home" element={<Home />} />
          </Route>

          <Route element={<RequireAuth />}>
            <Route path="/about-you" element={<AboutYou />} />
          </Route>

          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </div>
  )
}
