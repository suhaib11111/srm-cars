import { lazy, Suspense } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { CalendarDays, House, Search as SearchIcon, UserRound } from 'lucide-react'
import { GlassNavbar } from './components'
import { Loading } from './components/ui'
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
import { Handover, ReturnCheck, StaffToday } from './screens/staff/Staff'
import StaffDesk from './screens/staff/Desk'
import { AdminBookings, AdminCalendar, AdminLayout, AdminSales, Dashboard } from './screens/admin/Admin'
import { Cars, Customers, Promos, Staff } from './screens/admin/Manage'
import { Button } from './components'
import { Screen } from './components/ui'
import { MANAGER_ROLES, STAFF_ROLES } from './state/App'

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

/** Staff app and admin: only for the right roles */
function RequireRole({ roles }) {
  const { session, profile } = useApp()
  const { t } = useI18n()
  const loc = useLocation()
  if (session === undefined || (session && !profile)) return <div className="screen"><Loading /></div>
  if (!session) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (!roles.includes(profile.role)) {
    return (
      <Screen glow="top" className="center">
        <h1 className="title-md" style={{ marginTop: 80 }}>{t('This part is for the SRM CARS team')}</h1>
        <p className="muted">{t('Ask the owner to give your account access.')}</p>
        <Button to="/home">{t('Back to home')}</Button>
      </Screen>
    )
  }
  return <Outlet />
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
  const path = useLocation().pathname
  const wide = path.startsWith('/admin') || path === '/staff' // the admin panel and the staff desk use the whole screen
  return (
    <div className={`app-shell${wide ? ' wide' : ''}`}>
      <ProfileGate />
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

          <Route element={<RequireRole roles={STAFF_ROLES} />}>
            <Route path="/staff" element={<StaffDesk />} />
            <Route path="/staff/today" element={<StaffToday />} />
            <Route path="/staff/handover/:id" element={<Handover />} />
            <Route path="/staff/return/:id" element={<ReturnCheck />} />
          </Route>

          <Route element={<RequireRole roles={MANAGER_ROLES} />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin" element={<Dashboard />} />
              <Route path="/admin/bookings" element={<AdminBookings />} />
              <Route path="/admin/calendar" element={<AdminCalendar />} />
              <Route path="/admin/sales" element={<AdminSales />} />
              <Route path="/admin/customers" element={<Customers />} />
              <Route path="/admin/cars" element={<Cars />} />
              <Route path="/admin/staff" element={<Staff />} />
              <Route path="/admin/promos" element={<Promos />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </div>
  )
}
