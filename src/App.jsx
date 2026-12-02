import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { CalendarDays, House, Search as SearchIcon, UserRound } from 'lucide-react'
import { GlassNavbar } from './components'
import { Loading } from './components/ui'
import WhatsAppSheet from './components/WhatsAppSheet'
import { useI18n } from './i18n/I18n'
import { useApp } from './state/App'

import Welcome from './screens/auth/Welcome'
import Login from './screens/auth/Login'
import Verify from './screens/auth/Verify'
import AboutYou from './screens/auth/AboutYou'
import Home from './screens/customer/Home'
import Search from './screens/customer/Search'
import CarDetails from './screens/customer/CarDetails'
import { OccasionDetail, OccasionsHub } from './screens/customer/Occasions'
import Dates from './screens/booking/Dates'
import Extras from './screens/booking/Extras'
import Documents, { MyDocuments } from './screens/booking/Documents'
import Sent from './screens/booking/Sent'
import MyBookings, { BookingDetails } from './screens/account/Bookings'
import { Extend, Notifications, Rewards, Review, Saved } from './screens/account/More'
import Profile, { Credits } from './screens/account/Profile'
import { staffPage } from './lib/asset'

const ComponentsPreview = lazy(() => import('./dev/ComponentsPreview'))

/** Signed in but no name or phone yet (new email or Google account): ask for them first */
function ProfileGate() {
  const { profile } = useApp()
  const loc = useLocation()
  if (profile && (!profile.fullName?.trim() || !profile.phone?.replace(/\D/g, '')) && loc.pathname !== '/about-you') {
    return <Navigate to="/about-you" replace state={{ next: loc.pathname + loc.search }} />
  }
  return null
}

/** Signed-in only: otherwise go to Login and come back after */
function RequireAuth() {
  const { session } = useApp()
  const loc = useLocation()
  if (session === undefined) return <div className="screen"><Loading /></div>
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />
  return <Outlet />
}

/** Old links to /staff… and /admin…: the staff tools are their own page now (staff.html) */
function ToStaffPage() {
  const loc = useLocation()
  useEffect(() => { window.location.replace(staffPage(loc.pathname + loc.search)) }, [loc.pathname, loc.search])
  return <div className="screen"><Loading /></div>
}

/** Tab screens with the floating glass navbar */
function TabsLayout() {
  const { t } = useI18n()
  const tabs = [
    { to: '/home', label: t('Home'), icon: House },
    { to: '/search', label: t('Search'), icon: SearchIcon },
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
  const wide = useLocation().pathname === '/' // the Welcome screen fills iPads and laptops
  return (
    <div className={`app-shell${wide ? ' wide' : ''}`}>
      <ProfileGate />
      <WhatsAppSheet />
      <Suspense fallback={<div className="screen"><Loading /></div>}>
        <Routes>
          <Route path="/" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/verify" element={<Verify />} />
          {import.meta.env.DEV && <Route path="/dev/components" element={<ComponentsPreview />} />}

          <Route path="/cars/:id" element={<CarDetails />} />
          <Route path="/occasions" element={<OccasionsHub />} />
          <Route path="/occasions/:key" element={<OccasionDetail />} />

          <Route element={<TabsLayout />}>
            <Route path="/home" element={<Home />} />
            <Route path="/search" element={<Search />} />
            <Route element={<RequireAuth />}>
              <Route path="/bookings" element={<MyBookings />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>

          <Route element={<RequireAuth />}>
            <Route path="/about-you" element={<AboutYou />} />
            <Route path="/book/:carId/dates" element={<Dates />} />
            <Route path="/book/:carId/extras" element={<Extras />} />
            <Route path="/book/:carId/documents" element={<Documents />} />
            <Route path="/booking-sent/:id" element={<Sent />} />
            <Route path="/bookings/:id" element={<BookingDetails />} />
            <Route path="/bookings/:id/extend" element={<Extend />} />
            <Route path="/bookings/:id/review" element={<Review />} />
            <Route path="/saved" element={<Saved />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/rewards" element={<Rewards />} />
            <Route path="/documents" element={<MyDocuments />} />
            <Route path="/credits" element={<Credits />} />
          </Route>

          <Route path="/staff/*" element={<ToStaffPage />} />
          <Route path="/admin/*" element={<ToStaffPage />} />

          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </div>
  )
}
