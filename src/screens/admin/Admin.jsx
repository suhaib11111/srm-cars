import { useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft, Bell, CalendarDays, Car, ChartColumn, Download, LayoutDashboard, ListChecks, Search, Tag, Users, UserCog,
} from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import { BrandMark, Button, Chip, GlassNavbar } from '../../components'
import { Empty, ErrorNote, Loading, StatusPill } from '../../components/ui'
import api from '../../data/api'
import { translateIn, useI18n } from '../../i18n/I18n'
import { waLink } from '../../lib/config'
import { bookingCode, DAY, rentalDays } from '../../lib/pricing'
import { useLoad } from '../../state/App'
import { placeLabel } from '../account/Bookings'
import s from './Admin.module.css'

export const PAGES = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/bookings', label: 'Bookings', icon: ListChecks },
  { to: '/admin/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/admin/sales', label: 'Monthly sales', icon: ChartColumn },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/cars', label: 'Cars', icon: Car },
  { to: '/admin/staff', label: 'Staff', icon: UserCog },
  { to: '/admin/promos', label: 'Extras & promos', icon: Tag },
]

export function AdminLayout() {
  const { t } = useI18n()
  return (
    <div className={s.shell}>
      <aside className={s.side} aria-label={t('Admin')}>
        <div className={s.brand}><BrandMark height={40} chip /><p className="tiny faint" style={{ marginTop: 6 }}>{t('Admin')}</p></div>
        {PAGES.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}><Icon aria-hidden="true" />{t(label)}</NavLink>
        ))}
        <div className={s.sideFoot}><Link to="/home"><ArrowLeft className="flip-rtl" aria-hidden="true" />{t('Back to the app')}</Link></div>
      </aside>
      <div className={s.main}><Outlet /></div>
      <div className={s.phoneNav}>
        <GlassNavbar label={t('Admin')} tabs={[
          { to: '/admin', end: true, label: t('Home'), icon: LayoutDashboard },
          { to: '/admin/bookings', label: t('Bookings'), icon: ListChecks },
          { to: '/admin/calendar', label: t('Calendar'), icon: CalendarDays },
          { to: '/admin/sales', label: t('Sales'), icon: ChartColumn },
        ]} />
      </div>
    </div>
  )
}

export function Page({ title, sub, right, back = false, children }) {
  const { t } = useI18n()
  return (
    <main className={s.page}>
      <header className={s.head}>
        <div>
          {back && <Link to="/admin" className="small" style={{ display: 'inline-flex', gap: 6, alignItems: 'center', marginBottom: 6 }}><ArrowLeft size={14} className="flip-rtl" />{t('Dashboard')}</Link>}
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {right}
      </header>
      {children}
    </main>
  )
}

/** Everything the admin pages count from */
const EXTRA = { deco: 'Wedding decoration', seat: 'Child seat', driver: 'Extra driver', ins: 'Full insurance' }
const DETAIL = {
  package: 'Package', packagePrice: 'Package price', direction: 'Direction', flight: 'Flight number', passengers: 'Passengers', bags: 'Bags',
  driverLanguages: 'Driver’s languages', decoration: 'Decoration', hall: 'Hall', area: 'Driving area', city: 'Inside the city', outside: 'Outside the city',
}

export function useAdminData() {
  const bookings = useLoad(() => api.allBookings(), [])
  const cars = useLoad(() => api.adminCars(), [])
  const everyCar = cars.data || [] // with the ones removed from the menu
  return { bookings, cars, all: bookings.data || [], everyCar, fleet: everyCar.filter((c) => !c.removed), reload: () => { bookings.reload(); cars.reload() } }
}

export const monthKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}` }
const counted = (b) => ['active', 'completed'].includes(b.status)
export const salesOf = (list, key) => list.filter((b) => counted(b) && monthKey(b.startsAt) === key)
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()

/* ───────── Dashboard ───────── */
export function Dashboard() {
  const { t, money, fmt, time } = useI18n()
  const { bookings, all, fleet, reload } = useAdminData()
  const now = new Date()
  const thisKey = monthKey(now)
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const sum = (key) => salesOf(all, key).reduce((x, b) => x + b.total, 0)
  const sales = sum(thisKey), last = sum(monthKey(prev))
  const delta = last ? Math.round(((sales - last) / last) * 100) : null
  const out = all.filter((b) => b.status === 'active')
  const garage = fleet.filter((c) => c.status === 'maintenance').length
  const pickups = all.filter((b) => b.status === 'confirmed' && sameDay(b.startsAt, now)).sort((a, z) => a.startsAt.localeCompare(z.startsAt))
  const returns = out.filter((b) => sameDay(b.endsAt, now) || new Date(b.endsAt) < now)
  const lateN = out.filter((b) => new Date(b.endsAt).getTime() + 3600e3 < Date.now()).length
  const pending = all.filter((b) => b.status === 'pending').sort((a, z) => a.startsAt.localeCompare(z.startsAt))
  const year = Array.from({ length: 12 }, (_, i) => { const d = new Date(now.getFullYear(), i, 1); return { d, key: monthKey(d), v: sum(monthKey(d)) } })
  const max = Math.max(1, ...year.map((m) => m.v))
  const [sel, setSel] = useState(now.getMonth())

  async function decide(b, ok) { await api.setStatus(b.id, ok ? 'confirmed' : 'cancelled'); reload() }

  return (
    <Page back={false} title={t('Dashboard')} sub={fmt(now, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
      right={<Link to="/admin/bookings?f=pending" className={s.bell} aria-label={t('{n} new booking requests', { n: pending.length })}><Bell size={20} />{pending.length > 0 && <b>{pending.length}</b>}</Link>}>
      <ErrorNote error={bookings.error} onRetry={reload} />
      {bookings.loading && !bookings.data ? <Loading rows={2} /> : (
        <>
          <div className={s.kpis}>
            <div className={`${s.kpi} ${s.hero}`}><small>{t('Sales this month')}</small><b>{money(sales)}</b><span className={delta == null ? '' : delta >= 0 ? s.up : s.down}>{delta == null ? t('First month') : t('{d}% vs {m}', { d: (delta >= 0 ? '+' : '') + delta, m: fmt(prev, { month: 'short' }) })}</span></div>
            <div className={s.kpi}><small>{t('Cars out now')}</small><b>{out.length} / {fleet.length}</b><span>{t('{f} free · {g} garage', { f: Math.max(0, fleet.length - out.length - garage), g: garage })}</span></div>
            <div className={s.kpi}><small>{t('Pick-ups today')}</small><b>{pickups.length}</b><span>{pickups[0] ? t('next {time}', { time: time(pickups[0].startsAt) }) : t('none left')}</span></div>
            <div className={s.kpi}><small>{t('Returns today')}</small><b>{returns.length}</b><span className={lateN ? s.down : ''}>{lateN ? t('{n} running late', { n: lateN }) : t('all on time')}</span></div>
          </div>

          <div className={s.cols}>
            <section className="card stack">
              <div className="between"><b>{t('Monthly sales')}</b><Link to="/admin/sales" className="small">{t('Details')}</Link></div>
              <div className="between"><b style={{ fontSize: 24 }}>{money(year[sel].v)}</b><span className="small muted">{fmt(year[sel].d, { month: 'long', year: 'numeric' })}</span></div>
              <div className={s.chart}>
                {year.map((m, i) => (
                  <button key={m.key} type="button" className={sel === i ? s.on : ''} aria-label={`${fmt(m.d, { month: 'long' })}: ${money(m.v)}`} onClick={() => setSel(i)}>
                    <i style={{ height: Math.max(3, (m.v / max) * 90) }} />{fmt(m.d, { month: 'narrow' })}
                  </button>
                ))}
              </div>
            </section>

            <section className="stack">
              <div className="between"><b>{t('Waiting for approval')}</b><Link to="/admin/bookings?f=pending" className="small">{t('All')}</Link></div>
              {pending.length ? pending.slice(0, 5).map((b) => (
                <article key={b.id} className={`card ${s.rowCard}`}>
                  <div className="between"><span><b>{b.customer?.name} · {b.car?.model}</b><small className="muted" style={{ display: 'block', fontSize: 12 }}>{fmt(b.startsAt, { day: 'numeric', month: 'short' })} – {fmt(b.endsAt, { day: 'numeric', month: 'short' })} · {t(b.occasion || 'Self-drive')}</small></span><b className="lime-text">{money(b.total)}</b></div>
                  <div className={s.actions}>
                    <Button size="md" variant="glass" onClick={() => decide(b, false)}>{t('Reject')}</Button>
                    <Button size="md" onClick={() => decide(b, true)}>{t('Approve')}</Button>
                  </div>
                </article>
              )) : <Empty title={t('Nothing waiting')} text={t('New booking requests show up here.')} />}
            </section>
          </div>

          <b>{t('Manage')}</b>
          <div className={s.manage}>
            {PAGES.slice(4).map(({ to, label, icon: Icon }) => <Link key={to} to={to}><Icon aria-hidden="true" />{t(label)}</Link>)}
          </div>
          <Link to="/staff" className="small center">{t("Open the staff app (today's jobs)")}</Link>
        </>
      )}
    </Page>
  )
}

/* ───────── Bookings ───────── */
const FILTERS = ['all', 'pending', 'confirmed', 'active', 'completed', 'cancelled']
export function AdminBookings() {
  const { t, money, fmt, dayTime } = useI18n()
  const [params, setParams] = useSearchParams()
  const f = params.get('f') || 'all'
  const { bookings, all, reload } = useAdminData()
  const docs = useLoad(() => api.allDocuments(), [])
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [busy, setBusy] = useState(null)
  const needle = q.trim().toLowerCase()
  const rows = all.filter((b) => (f === 'all' || b.status === f) &&
    (!needle || bookingCode(b.id).toLowerCase().includes(needle) || b.customer?.name?.toLowerCase().includes(needle) || b.car?.name?.toLowerCase().includes(needle) || (b.customer?.phone || '').replace(/\s/g, '').includes(needle.replace(/\s/g, ''))))
  const docCount = (id) => (docs.data || []).filter((d) => d.customerId === id)

  async function go(b, status) { setBusy(b.id); try { await api.setStatus(b.id, status); reload() } finally { setBusy(null) } }

  return (
    <Page title={t('Bookings')} sub={t('{n} bookings', { n: all.length })}>
      <div className="hscroll" style={{ marginInline: 0, padding: 0 }}>
        {FILTERS.map((x) => <Chip key={x} tone="lime" selected={f === x} onClick={() => setParams(x === 'all' ? {} : { f: x }, { replace: true })}>{t(x === 'all' ? 'All' : x[0].toUpperCase() + x.slice(1))} {x === 'all' ? all.length : all.filter((b) => b.status === x).length}</Chip>)}
      </div>
      <label className="row card" style={{ padding: '0 16px', height: 52 }}>
        <Search size={18} aria-hidden="true" /><span className="sr-only">{t('Search bookings')}</span>
        <input className="grow" style={{ background: 'none', border: 0, outline: 0, color: 'var(--text)', fontSize: 15 }} placeholder={t('Search name, phone, car or #SRM…')} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <ErrorNote error={bookings.error} onRetry={reload} />
      {bookings.loading && !bookings.data ? <Loading rows={4} /> : rows.length ? (
        <div className={`${s.list} ${s.two}`}>
          {rows.map((b) => {
            const isOpen = open === b.id
            const d = docCount(b.customerId)
            return (
              <article key={b.id} className={`card ${s.rowCard}`}>
                <button type="button" className={s.rowTop} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : b.id)}>
                  <span className="grow">
                    <span className="row"><span className={s.id}>{bookingCode(b.id)}</span><StatusPill status={b.status} /></span>
                    <b style={{ display: 'block', marginTop: 6 }}>{b.customer?.name || '—'} · {b.car?.model}</b>
                    <small>{fmt(b.startsAt, { day: 'numeric', month: 'short' })} – {fmt(b.endsAt, { day: 'numeric', month: 'short' })} · {t(b.occasion || 'Self-drive')}</small>
                  </span>
                  <b className="lime-text">{money(b.total)}</b>
                </button>
                {isOpen && (
                  <div className="stack" style={{ gap: 10 }}>
                    <dl className="kv small" style={{ margin: 0 }}>
                      <div><dt>{t('Phone')}</dt><dd dir="ltr">{b.customer?.phone || '—'}</dd></div>
                      <div><dt>{t('Pick-up')}</dt><dd>{dayTime(b.startsAt)} · {placeLabel(b, t)}</dd></div>
                      <div><dt>{t('Return')}</dt><dd>{dayTime(b.endsAt)} · {t('{n} days', { n: rentalDays(b.startsAt, b.endsAt) })}</dd></div>
                      {b.extras.length > 0 && <div><dt>{t('Extras')}</dt><dd>{b.extras.map((x) => t(EXTRA[x] || x)).join(' · ')}</dd></div>}
                      {b.promoCode && <div><dt>{t('Promo')}</dt><dd>{b.promoCode} · −{money(b.discount)}</dd></div>}
                      {b.freeDay && <div><dt>{t('Loyalty')}</dt><dd>{t('1 free day')}</dd></div>}
                      {Object.entries(b.details || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => <div key={k}><dt>{t(DETAIL[k] || k)}</dt><dd>{[v].flat().map((x) => (k === 'packagePrice' ? money(x) : t(DETAIL[x] || String(x)))).join(' · ')}</dd></div>)}
                      <div><dt>{t('Documents')}</dt><dd>{d.length === 4 ? (d.every((x) => x.verified) ? t('Verified') : t('Uploaded, not checked')) : t('{n} of 4 uploaded', { n: d.length })}</dd></div>
                      <div><dt>{t('Deposit')}</dt><dd>{money(b.deposit)}</dd></div>
                    </dl>
                    <div className={s.actions}>
                      {b.customer?.phone && <Button size="md" variant="glass" icon={<WhatsAppIcon green />} onClick={() => window.open(waLink(translateIn(b.customer.lang).t('Hello {name}, about your booking {code} – SRM CARS', { name: b.customer.name.split(' ')[0], code: bookingCode(b.id) }), b.customer.phone), '_blank')}>{t('WhatsApp')}</Button>}
                      {b.status === 'pending' && <><Button size="md" variant="glass" loading={busy === b.id} onClick={() => go(b, 'cancelled')}>{t('Reject')}</Button><Button size="md" loading={busy === b.id} onClick={() => go(b, 'confirmed')}>{t('Approve')}</Button></>}
                      {b.status === 'confirmed' && <Button size="md" to={`/staff/handover/${b.id}`}>{t('Car handed over')}</Button>}
                      {b.status === 'active' && <Button size="md" to={`/staff/return/${b.id}`}>{t('Car returned')}</Button>}
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      ) : <Empty title={t('No bookings here')} />}
    </Page>
  )
}

/* ───────── Fleet calendar ───────── */
export function AdminCalendar() {
  const { t, fmt, time, day } = useI18n()
  const { bookings, all, fleet } = useAdminData()
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 3 + i); return d }), [])
  const [sel, setSel] = useState(3)
  const d0 = new Date(days[sel]); d0.setHours(0, 0, 0, 0)
  const d1 = new Date(d0.getTime() + DAY)
  const rows = fleet.map((c) => {
    const b = all.find((x) => x.carId === c.id && ['pending', 'confirmed', 'active'].includes(x.status) && new Date(x.startsAt) < d1 && new Date(x.endsAt) > d0)
    const state = c.status === 'maintenance' ? 'garage' : b ? (b.status === 'pending' ? 'wait' : 'out') : 'free'
    return { c, b, state }
  })
  const n = (k) => rows.filter((r) => r.state === k).length
  const label = { out: t('Out'), free: t('Available'), garage: t('Garage'), wait: t('Waiting') }
  return (
    <Page title={t('Fleet calendar')} sub={t('Tap a day to see every car')}>
      <div className={s.days} role="tablist" aria-label={t('Day')}>
        {days.map((d, i) => (
          <button key={i} type="button" role="tab" aria-selected={sel === i} className={sel === i ? s.on : ''} onClick={() => setSel(i)}>
            <small>{fmt(d, { weekday: 'short' })}</small><b>{d.getDate()}</b>
          </button>
        ))}
      </div>
      <div className="tiles">
        <div className="tile"><b>{n('out') + n('wait')}</b><small>{t('OUT')}</small></div>
        <div className="tile"><b className="lime-text">{n('free')}</b><small>{t('Available')}</small></div>
        <div className="tile"><b>{n('garage')}</b><small>{t('GARAGE')}</small></div>
      </div>
      {bookings.loading && !bookings.data ? <Loading rows={4} height={60} /> : (
        <section className="card">
          <p className="small muted" style={{ marginBottom: 6 }}>{day(days[sel])}</p>
          {rows.map(({ c, b, state }) => (
            <div key={c.id} className={s.carRow}>
              <span className={`${s.dot}${state === 'free' ? ' ' + s.on : ''}`} aria-hidden="true" />
              <span className="grow"><b className="small">{c.name}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>
                {state === 'free' ? t('Available all day') : state === 'garage' ? t('In the garage') : t('{who} · {from} → {to}', { who: b.customer?.name || '', from: fmt(b.startsAt, { day: 'numeric', month: 'short' }) + ' ' + time(b.startsAt), to: fmt(b.endsAt, { day: 'numeric', month: 'short' }) + ' ' + time(b.endsAt) })}
              </small></span>
              <span className={`status status-${state === 'free' ? 'available' : state === 'garage' ? 'maintenance' : state === 'wait' ? 'pending' : 'rented'}`}>{label[state]}</span>
            </div>
          ))}
        </section>
      )}
    </Page>
  )
}

/* ───────── Monthly sales ───────── */
const RULES = [
  { kind: 'pickup_1d', label: 'Pick-up tomorrow', test: (b, now) => b.status === 'confirmed' && new Date(b.startsAt) - now < DAY * 1.5 && new Date(b.startsAt) > now },
  { kind: 'return_24h', label: 'Return in 24 hours', test: (b, now) => b.status === 'active' && new Date(b.endsAt) - now < DAY && new Date(b.endsAt) - now > 2 * 3600e3 },
  { kind: 'return_2h', label: 'Return in 2 hours', test: (b, now) => b.status === 'active' && new Date(b.endsAt) - now <= 2 * 3600e3 && new Date(b.endsAt) > now },
  { kind: 'late_30m', label: 'Late by 30 minutes', test: (b, now) => b.status === 'active' && now - new Date(b.endsAt) > 30 * 60e3 },
]

export function AdminSales() {
  const { t, money, fmt, day, dayTime } = useI18n()
  const { bookings, all } = useAdminData()
  const sent = useLoad(() => api.sentReminders(), [])
  const now = new Date()
  const months = Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - 11 + i, 1))
  const [m, setM] = useState(11)
  const key = monthKey(months[m])
  const rows = salesOf(all, key).sort((a, z) => a.startsAt.localeCompare(z.startsAt))
  const total = rows.reduce((x, b) => x + b.total, 0)
  const prevTotal = m > 0 ? salesOf(all, monthKey(months[m - 1])).reduce((x, b) => x + b.total, 0) : 0
  const daysN = rows.reduce((x, b) => x + rentalDays(b.startsAt, b.endsAt), 0)
  const weeks = [0, 1, 2, 3, 4].map((w) => rows.filter((b) => Math.min(4, Math.floor((new Date(b.startsAt).getDate() - 1) / 7)) === w).reduce((x, b) => x + b.total, 0))
  const wMax = Math.max(1, ...weeks)
  const isSent = (b, kind) => (sent.data || []).some((r) => r.booking_id === b.id && r.kind === kind)

  async function remind(b, rule) {
    const { t, dayTime } = translateIn(b.customer?.lang || 'ku') // the customer's language, not the staff's
    const text = {
      pickup_1d: t('Hello {name}, your {car} is ready {time}. Bring your ID and licence. – SRM CARS', { name: b.customer?.name?.split(' ')[0] || '', car: b.car?.model, time: dayTime(b.startsAt) }),
      return_24h: t('Hello {name}, please return the {car} by {time}. Need more days? Reply here. – SRM CARS', { name: b.customer?.name?.split(' ')[0] || '', car: b.car?.model, time: dayTime(b.endsAt) }),
      return_2h: t('Hello {name}, 2 hours left: return the {car} by {time}. – SRM CARS', { name: b.customer?.name?.split(' ')[0] || '', car: b.car?.model, time: dayTime(b.endsAt) }),
      late_30m: t('Hello {name}, the {car} was due at {time}. Please call us. – SRM CARS', { name: b.customer?.name?.split(' ')[0] || '', car: b.car?.model, time: dayTime(b.endsAt) }),
    }[rule.kind]
    window.open(waLink(text, b.customer?.phone || ''), '_blank')
    await api.logReminder(b.id, rule.kind); sent.reload()
  }

  function exportCsv() {
    const head = ['Booking', 'Customer', 'Phone', 'Car', 'Plate', 'Occasion', 'From', 'To', 'Days', 'Price per day', 'Total', 'Status']
    const lines = rows.map((b) => [bookingCode(b.id), b.customer?.name, b.customer?.phone, b.car?.name, b.car?.plate, b.occasion, b.startsAt, b.endsAt, rentalDays(b.startsAt, b.endsAt), b.car?.pricePerDay, b.total, b.status])
    const csv = [head, ...lines].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `srm-cars-sales-${key}.csv`; a.click()
  }

  const due = RULES.flatMap((r) => all.filter((b) => r.test(b, now)).map((b) => ({ b, r })))

  return (
    <Page title={t('Monthly sales')} right={<Button size="md" variant="glass" icon={<Download />} onClick={exportCsv} disabled={!rows.length}>{t('Export CSV')}</Button>}>
      <div className={s.days}>
        {months.map((d, i) => <button key={i} type="button" className={m === i ? s.on : ''} aria-pressed={m === i} onClick={() => setM(i)}><small>{d.getFullYear()}</small><b style={{ fontSize: 15 }}>{fmt(d, { month: 'short' })}</b></button>)}
      </div>
      {bookings.loading && !bookings.data ? <Loading rows={2} /> : (
        <>
          <div className={s.kpis}>
            <div className={`${s.kpi} ${s.hero}`}><small>{t('Total sales · {m}', { m: fmt(months[m], { month: 'long' }) })}</small><b>{money(total)}</b><span className={total >= prevTotal ? s.up : s.down}>{prevTotal ? t('{d}% vs last month', { d: (total >= prevTotal ? '+' : '') + Math.round(((total - prevTotal) / prevTotal) * 100) }) : '—'}</span></div>
            <div className={s.kpi}><small>{t('Rentals')}</small><b>{rows.length}</b></div>
            <div className={s.kpi}><small>{t('Days rented')}</small><b>{daysN}</b></div>
            <div className={s.kpi}><small>{t('Average per rental')}</small><b>{money(rows.length ? total / rows.length : 0)}</b></div>
          </div>
          <section className="card stack">
            <b>{t('By week')}</b>
            {weeks.map((v, i) => (
              <div key={i} className="row small"><span style={{ width: 64 }} className="muted">{t('Week {n}', { n: i + 1 })}</span><div className={`${s.bar} grow`}><i style={{ width: `${(v / wMax) * 100}%` }} /></div><b style={{ width: 70, textAlign: 'end' }}>{money(v)}</b></div>
            ))}
          </section>

          <section className="card stack">
            <div className="between"><b>{t('Reminders')}</b><span className="small faint">{t('WhatsApp + app')}</span></div>
            {due.length ? due.map(({ b, r }) => (
              <div key={b.id + r.kind} className={s.carRow}>
                <span className="grow"><b className="small">{b.customer?.name} · {b.car?.model}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t(r.label)} · {dayTime(r.kind === 'pickup_1d' ? b.startsAt : b.endsAt)}</small></span>
                <Button size="md" variant={isSent(b, r.kind) ? 'glass' : 'primary'} icon={<WhatsAppIcon green={isSent(b, r.kind)} />} onClick={() => remind(b, r)}>{isSent(b, r.kind) ? t('Sent') : t('Send')}</Button>
              </div>
            )) : <p className="small faint">{t('No reminders due right now.')}</p>}
          </section>

          <section className="card">
            <b>{t('All rentals · {n}', { n: rows.length })}</b>
            {rows.length ? (
              <div className={s.scrollX}>
                <table className={s.table}>
                  <thead><tr><th>{t('Car')}</th><th>{t('Customer')}</th><th>{t('Dates')}</th><th>{t('Total')}</th></tr></thead>
                  <tbody>{rows.map((b) => (
                    <tr key={b.id}><td><b>{b.car?.name}</b><br /><span className="faint">{bookingCode(b.id)}</span></td><td>{b.customer?.name}<br /><span className="faint">{t(b.occasion || '')}</span></td><td>{day(b.startsAt)} → {day(b.endsAt)}<br /><span className="faint">{t('{n} days', { n: rentalDays(b.startsAt, b.endsAt) })} × {money(b.car?.pricePerDay)}</span></td><td><b className="lime-text">{money(b.total)}</b><br /><StatusPill status={b.status} /></td></tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="small faint" style={{ marginTop: 8 }}>{t('No rentals this month yet.')}</p>}
          </section>
        </>
      )}
    </Page>
  )
}
