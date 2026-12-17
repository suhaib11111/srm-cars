// The staff page (staff.html) – one page for all staff and the owner, on the office iPad or a laptop.
// Staff accounts see the office sections; the owner, signed in with their own account, also sees the owner sections (see owner.jsx).
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import {
  BellRing, CalendarCheck, CalendarDays, Car, ChartColumn, ExternalLink, FileSignature, IdCard, KeyRound, LayoutDashboard, ListChecks,
  LogOut, PencilLine, Settings, Tag, UserCog, Users, Volume2, VolumeX, X,
} from 'lucide-react'
import { BrandMark, Button, GoogleIcon } from '../../components'
import { Field, LanguageMenu, Loading, Toggle } from '../../components/ui'
import api, { isDemo } from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { carMenu } from '../../lib/asset'
import { staffReminder } from '../../lib/reminders'
import { STAFF_ROLES, useApp, useLoad } from '../../state/App'
import { useRouteMotion } from '../../components/MotionRoot'
import { listenForTaps, setSoundOn, soundOn } from '../../lib/sound'
import Desk from './Desk'
import { OwnerProvider, useOwner } from './owner'
import Rental from './Rental'
import { Handover, ReturnCheck, StaffToday } from './Staff'
import Verifications from './Verifications'
import s from './StaffApp.module.css'

// Renting out a car loads with the page; the owner's pages and Contracts download the first time they are opened
const part = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })))
const Contracts = lazy(() => import('./Contracts'))
const Dashboard = part(() => import('../admin/Admin'), 'Dashboard')
const AdminBookings = part(() => import('../admin/Admin'), 'AdminBookings')
const AdminCalendar = lazy(() => import('../admin/Calendar'))
const Cars = part(() => import('../admin/CarMenu'), 'Cars')
const Customers = part(() => import('../admin/Manage'), 'Customers')
const Promos = part(() => import('../admin/Manage'), 'Promos')
const StaffRoles = part(() => import('../admin/Manage'), 'Staff')

const STAFF_LANGS = ['en', 'ku', 'ar'] // the staff page is translated into these (src/i18n/table/staff.tsv)
// Office = only what is needed to rent out a car. Everything else is in the owner part.
const OFFICE = [
  { to: '/staff?tab=cars', tab: 'cars', label: 'Cars', icon: Car },
  { to: '/staff?tab=rent', tab: 'rent', label: 'New rental', icon: KeyRound },
  { to: '/staff/verify', label: 'Verifications', icon: IdCard, desk: true },
  { to: '/admin/contracts', label: 'Contracts', icon: FileSignature, desk: true },
]
const DESK_ROLES = ['staff', 'manager', 'owner'] // check ID photos and sign contracts (not drivers)
const isManagerRole = (p) => ['manager', 'owner'].includes(p?.role)
const OWNER = [
  { to: '/admin', end: true, label: 'Dashboard', icon: LayoutDashboard },
  { to: '/staff?tab=returns', tab: 'returns', label: 'Returns & reminders', icon: BellRing },
  { to: '/admin/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/admin/bookings', label: 'All bookings', icon: ListChecks },
  { to: '/staff?tab=app', tab: 'app', label: 'App bookings', icon: CalendarCheck },
  { to: '/staff?tab=people', tab: 'people', label: 'Customers', icon: Users },
  { to: '/admin/customers', label: 'Customer accounts', icon: Users },
  { to: '/staff?tab=sales', tab: 'sales', label: 'Monthly sales', icon: ChartColumn },
  { to: '/admin/cars', label: 'Edit the car menu', icon: PencilLine },
  { to: '/admin/promos', label: 'Extras & reviews', icon: Tag },
  { to: '/admin/staff', label: 'Staff & roles', icon: UserCog },
]

export default function StaffApp() {
  const { session, profile } = useApp()
  if (session === undefined || (session && !profile)) return <div className={s.center}><Loading rows={2} /></div>
  if (!session) return <StaffLogin />
  if (!STAFF_ROLES.includes(profile.role)) return <NotStaff />
  return <OwnerProvider><Shell /></OwnerProvider>
}

/* ───────── the page: sidebar + content ───────── */
function Shell() {
  const { t } = useI18n()
  const { profile, setProfile } = useApp()
  const o = useOwner()
  const loc = useLocation()
  const tab = new URLSearchParams(loc.search).get('tab') || 'cars'
  const [dialog, setDialog] = useState(null) // 'settings'
  useRouteMotion(loc.pathname + '|' + tab)
  useEffect(() => listenForTaps(), []) // soft click sounds (Settings can turn them off)
  const bookings = useLoad(() => api.allBookings(), [loc.pathname, tab])
  const due = (bookings.data || []).filter((b) => b.status === 'active' && staffReminder(b).due).length
  const docs = useLoad(() => api.allDocuments(), [loc.pathname], 30e3)
  const toCheck = new Set((docs.data || []).filter((d) => d.status === 'pending').map((d) => d.customerId)).size
  const isOn = (it) => (it.tab ? loc.pathname === '/staff' && tab === it.tab : it.end ? loc.pathname === it.to : loc.pathname.startsWith(it.to))

  async function shift(on) { setProfile(await api.updateProfile({ onShift: on })) }

  const item = (it) => (
    <Link key={it.to} to={it.to} className={isOn(it) ? s.on : ''} aria-current={isOn(it) ? 'page' : undefined}>
      <it.icon aria-hidden="true" /><span>{t(it.label)}</span>
      {it.tab === 'returns' && due > 0 && <b className={s.count}>{due}<span className="sr-only"> {t('reminders due')}</span></b>}
      {it.to === '/staff/verify' && toCheck > 0 && <b className={s.count}>{toCheck}<span className="sr-only"> {t('to check')}</span></b>}
    </Link>
  )

  return (
    <div className={s.shell}>
      <aside className={`${s.side} dark-zone`} aria-label={t('Staff page')}>
        <div className={s.brand}>
          <BrandMark height={84} className={s.logo} />
          <p>{t('Staff page')}</p>
          <div className={s.langTop}><LanguageMenu codes={STAFF_LANGS} /></div>
          <button type="button" className={s.topSettings} onClick={() => setDialog('settings')} aria-label={t('Settings')}><Settings aria-hidden="true" /></button>
        </div>
        <nav className={s.nav} aria-label={t('Sections')}>
          <p className={s.group}>{t('Office')}</p>
          {OFFICE.filter((it) => (!it.desk || DESK_ROLES.includes(profile.role)) && (!it.managers || isManagerRole(profile))).map(item)}
          {o.owner && <>
            <p className={s.group}>{t('Owner')}</p>
            {OWNER.map(item)}
          </>}
        </nav>
        <div className={s.foot}>
          <div className={s.shift}>
            <span><b>{profile.fullName || profile.email}</b><small>{profile.onShift ? t('On shift') : t('Off shift')}</small></span>
            <Toggle label={t('On shift')} on={!!profile.onShift} onChange={shift} />
          </div>
          <a className={s.footLink} href={carMenu()} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t('Open the car menu')}</a>
          <button type="button" className={s.footLink} onClick={() => setDialog('settings')}><Settings aria-hidden="true" />{t('Settings')}</button>
        </div>
      </aside>

      <div className={s.main} data-pages>
        <Suspense fallback={<div className={s.pageWait}><Loading rows={3} height={120} /></div>}>
        <Routes>
          <Route path="/" element={<Navigate to="/staff" replace />} />
          <Route path="/staff" element={<Desk />} />
          <Route path="/staff/today" element={<StaffToday />} />
          <Route path="/staff/handover/:id" element={<Handover />} />
          <Route path="/staff/return/:id" element={<ReturnCheck />} />
          <Route path="/staff/rental/:id" element={<Rental />} />
          <Route path="/staff/verify" element={<Verifications />} />
          <Route path="/admin/contracts" element={DESK_ROLES.includes(profile.role) ? <Contracts /> : <Navigate to="/staff" replace />} />
          <Route element={<OwnerOnly />}>
            <Route path="/admin/cars" element={<Cars />} />
            <Route path="/admin" element={<Dashboard />} />
            <Route path="/admin/bookings" element={<AdminBookings />} />
            <Route path="/admin/calendar" element={<AdminCalendar />} />
            <Route path="/admin/sales" element={<Navigate to="/staff?tab=sales" replace />} />
            <Route path="/admin/customers" element={<Customers />} />
            <Route path="/admin/staff" element={<StaffRoles />} />
            <Route path="/admin/promos" element={<Promos />} />
          </Route>
          <Route path="*" element={<Navigate to="/staff" replace />} />
        </Routes>
        </Suspense>
      </div>

      {dialog === 'settings' && <SettingsDialog onClose={() => setDialog(null)} />}
    </div>
  )
}

/** Owner sections: only for the owner's own account. Staff who open such a link land on Cars. */
function OwnerOnly() {
  const o = useOwner()
  return o.owner ? <Outlet /> : <Navigate to="/staff" replace />
}

/* ───────── dialogs ───────── */
function Dialog({ title, onClose, children }) {
  const { t } = useI18n()
  const box = useRef(null)
  useEffect(() => {
    const prev = document.activeElement
    box.current?.querySelector('input, button:not([data-close])')?.focus()
    const key = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => { window.removeEventListener('keydown', key); prev?.focus?.() }
  }, [onClose])
  return (
    <div className={s.backdrop} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section ref={box} className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="dlg-title">
        <header><h2 id="dlg-title">{title}</h2><button type="button" data-close className={s.close} onClick={onClose} aria-label={t('Close')}><X aria-hidden="true" /></button></header>
        {children}
      </section>
    </div>
  )
}

function SettingsDialog({ onClose }) {
  const { t } = useI18n()
  const { profile } = useApp()
  const [mine, setMine] = useState('')
  const [mineMsg, setMineMsg] = useState('')
  const [busy, setBusy] = useState('')
  const [sound, setSound] = useState(soundOn)
  async function saveMine(e) {
    e.preventDefault(); setBusy('mine'); setMineMsg('')
    try { await api.setMyPassword(mine); setMine(''); setMineMsg(t('Saved. Next time sign in with your email and this password.')) } catch (x) { setMineMsg(t(x.message)) } finally { setBusy('') }
  }
  return (
    <Dialog title={t('Settings')} onClose={onClose}>
      <div className={s.account}>
        <b>{profile.fullName || t('Staff')}</b>
        <small>{profile.email} · {t(profile.role)}</small>
      </div>
      <form className={s.form} onSubmit={saveMine}>
        <h3>{t('My password')}</h3>
        <p className={s.muted}>{t('Sign in on this page with your email and password. At least 8 characters.')}</p>
        <input className="input" type="password" autoComplete="new-password" aria-label={t('New password')} placeholder={t('New password')} value={mine} onChange={(e) => setMine(e.target.value)} />
        {mineMsg && <p className={s.note} role="status">{mineMsg}</p>}
        <Button type="submit" size="md" variant="glass" loading={busy === 'mine'} disabled={mine.length < 8}>{t('Save my password')}</Button>
      </form>
      <Button variant="glass" full icon={sound ? <Volume2 /> : <VolumeX />} aria-pressed={sound} data-sound="none" onClick={() => { setSoundOn(!sound); setSound(!sound) }}>{sound ? t('Sounds on') : t('Sounds off')}</Button>
      <Button variant="glass" full icon={<ExternalLink />} onClick={() => window.open(carMenu(), '_blank', 'noopener')}>{t('Open the car menu')}</Button>
      <Button variant="glass" full icon={<LogOut />} onClick={() => api.signOut()}>{t('Sign out')}</Button>
    </Dialog>
  )
}

/* ───────── sign in ───────── */
function StaffLogin() {
  const { t } = useI18n()
  const [mode, setMode] = useState('password') // 'password' | 'code'
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  async function run(fn) { setBusy(true); setErr(''); try { await fn() } catch (x) { setErr(t(x.message || 'Something went wrong. Try again.')) } finally { setBusy(false) } }
  const submit = (e) => {
    e.preventDefault()
    if (!okEmail) return setErr(t('Enter a valid email, like name@gmail.com.'))
    if (mode === 'password') return run(() => api.signInWithPassword(email, pw))
    if (!sent) return run(async () => { await api.sendEmailCode(email.trim()); setSent(true) })
    return run(() => api.verifyEmailCode(email.trim(), code))
  }

  return (
    <main className={`${s.login} dark-zone`}>
      <div className={s.langCorner}><LanguageMenu codes={STAFF_LANGS} /></div>
      <form className={s.loginCard} onSubmit={submit} noValidate>
        <BrandMark height={110} className={s.loginLogo} />
        <h1>{t('Staff page')}</h1>
        <p className={s.muted}>{t('Sign in with the office account or your own.')}</p>
        <Field label={t('Email')} id="semail">
          <input id="semail" className="input" type="email" inputMode="email" autoComplete="username" dir="ltr" value={email} onChange={(e) => { setEmail(e.target.value); setErr('') }} />
        </Field>
        {mode === 'password' ? (
          <Field label={t('Password')} id="spw">
            <input id="spw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => { setPw(e.target.value); setErr('') }} />
          </Field>
        ) : sent && (
          <Field label={t('6-digit code from the email')} id="scode">
            <input id="scode" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} dir="ltr" value={code} onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setErr('') }} />
          </Field>
        )}
        {isDemo && <p className={s.hint}>{t('Demo: any email and any password of 8+ letters. Sign in as ahmed@example.com to see the owner sections.')}</p>}
        {err && <p className={s.err} role="alert">{err}</p>}
        <Button type="submit" full loading={busy}>{mode === 'password' ? t('Sign in') : sent ? t('Sign in') : t('Email me a code')}</Button>
        <div className={s.or}>{t('First time here?')}</div>
        <Button variant="glass" full icon={<GoogleIcon />} onClick={() => run(() => api.signInWithGoogle('/staff.html'))}>{t('Continue with Google')}</Button>
        <button type="button" className={s.switch} onClick={() => { setMode(mode === 'password' ? 'code' : 'password'); setSent(false); setErr('') }}>
          {mode === 'password' ? t('Sign in with an email code instead') : t('Sign in with a password instead')}
        </button>
        <a className={s.switch} href={carMenu()}>{t('Go to the car menu')}</a>
      </form>
    </main>
  )
}

function NotStaff() {
  const { t } = useI18n()
  const { profile } = useApp()
  return (
    <main className={`${s.login} dark-zone`}>
      <div className={s.langCorner}><LanguageMenu codes={STAFF_LANGS} /></div>
      <div className={s.loginCard}>
        <BrandMark height={110} className={s.loginLogo} />
        <h1>{t('This page is for SRM CARS staff')}</h1>
        <p className={s.muted}>{t('{email} is a customer account. Ask the owner to give it staff access (Owner tools → Staff & roles).', { email: profile?.email || '' })}</p>
        <Button full variant="glass" icon={<LogOut />} onClick={() => api.signOut()}>{t('Sign out')}</Button>
        <a className={s.switch} href={carMenu()}>{t('Go to the car menu')}</a>
      </div>
    </main>
  )
}
