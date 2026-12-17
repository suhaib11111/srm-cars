// Staff desk – the office screen for an iPad or a laptop (it still works on a phone).
//   Cars          every car and its state; rented cars keep their photo under a RENTED sticker, with who has them and when they come back
//   New rental    step by step: 1 customer (has the app / walk-in) → 2 car → 3 return and price → 4 ID and licence → 5 check and sign
//   Returns       rentals coming back; reminders every 3 hours in the last week: in the app for app customers
//                 (automatic, WhatsApp optional), on WhatsApp for walk-ins (staff tap Send)
//   Customers     everyone who signed up, with their ID and licence photos
//   App bookings  pick-ups and returns booked in the app (hand-over / return checks)
//   Monthly sales
// Cars and New rental are for all staff; the other sections are for the owner (see owner.jsx).
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Bell, BellRing, CalendarCheck, Car, ChartColumn, Check, FileSignature, FileText, IdCard, KeyRound, Lock, Mail, Phone, RefreshCw, Search, Smartphone, UserPlus, Users, X } from 'lucide-react'
import ContractFiles from '../../components/ContractFiles'
import CountUp from '../../components/CountUp'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import { Button, Chip } from '../../components'
import { Empty, ErrorNote, Field, Loading } from '../../components/ui'
import api from '../../data/api'
import { LANGUAGES, useI18n } from '../../i18n/I18n'
import { imgProps } from '../../lib/brands'
import { play } from '../../lib/sound'
import { telLink, waLink } from '../../lib/config'
import { DOC_KINDS } from '../../lib/cardPhoto'
import { DAY, DEPOSIT, isMonthly, priceOf, rentalDays, rentFor } from '../../lib/pricing'
import { inReminderWindow, REMIND_WINDOW, reminderLink, staffReminder } from '../../lib/reminders'
import { useLoad } from '../../state/App'
import { monthKey, salesOf } from '../admin/Admin'
import { ymd } from '../booking/shared'
import { useOwner } from './owner'
import ContractSign from './ContractSign'
import { buildJobs, CardMatch, DeskPhotos, DocsCheck } from './Staff'
import s from './Desk.module.css'
import cs from './Contracts.module.css'

const FUELS = ['¼', '½', '¾', 'Full']

const SECTIONS = [
  { key: 'cars', label: 'Cars', icon: Car },
  { key: 'rent', label: 'New rental', icon: KeyRound },
  { key: 'returns', label: 'Returns & reminders', icon: BellRing, owner: true },
  { key: 'people', label: 'Customers', icon: Users, owner: true },
  { key: 'app', label: 'App bookings', icon: CalendarCheck, owner: true },
  { key: 'sales', label: 'Monthly sales', icon: ChartColumn, owner: true },
]

function useNow(ms = 60e3) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

/** 3d 4h · 5h 20m · 12m */
function span(ms, t) {
  const a = Math.abs(ms), d = Math.floor(a / DAY), h = Math.floor((a % DAY) / 3600e3), m = Math.floor((a % 3600e3) / 60e3)
  return d ? t('{d}d {h}h', { d, h }) : h ? t('{h}h {m}m', { h, m }) : t('{m}m', { m })
}

export default function Desk() {
  const { t, fmt } = useI18n()
  const { owner } = useOwner()
  const [params, setParams] = useSearchParams()
  const tab = SECTIONS.some((x) => x.key === params.get('tab') && (!x.owner || owner)) ? params.get('tab') : 'cars'
  const cur = SECTIONS.find((x) => x.key === tab)
  const go = (key, extra) => { setParams({ tab: key, ...(extra || {}) }); window.scrollTo({ top: 0 }) }

  const cars = useLoad(() => api.adminCars(), [])
  const bookings = useLoad(() => api.allBookings(), [])
  const [refreshed, setRefreshed] = useState(0)
  const reload = () => { cars.reload(); bookings.reload(); setRefreshed((x) => x + 1) }
  const now = useNow()
  const all = bookings.data || []
  const active = all.filter((b) => b.status === 'active')
  const loading = (cars.loading && !cars.data) || (bookings.loading && !bookings.data)
  const data = { cars: (cars.data || []).filter((c) => !c.removed), all, active, now, go, reload, refreshed }

  return (
    <div className={s.page}>
      <header className={s.top}>
        <div>
          <h1>{t(cur.label)}</h1>
          <p className={s.when}>{fmt(now, { weekday: 'long', day: 'numeric', month: 'long' })} · {fmt(now, { hour: '2-digit', minute: '2-digit', hour12: false })}</p>
        </div>
        <button type="button" className={s.refresh} onClick={reload} aria-label={t('Refresh')} title={t('Refresh')}><RefreshCw aria-hidden="true" /></button>
      </header>
      <ErrorNote error={cars.error || bookings.error} onRetry={reload} />
      {loading ? <Loading rows={3} height={170} /> : (
        <div key={tab} data-swap className={s.swap}>
          {tab === 'cars' && <Fleet {...data} />}
          {tab === 'rent' && <RentForm key={`${params.get('car') || ''}-${params.get('cust') || ''}-${params.get('n') || ''}`} {...data} />}
          {tab === 'returns' && <Returns {...data} />}
          {tab === 'people' && <People key={params.get('q') || ''} {...data} />}
          {tab === 'app' && <AppJobs {...data} />}
          {tab === 'sales' && <Sales {...data} />}
        </div>
      )}
    </div>
  )
}

/* ───────── Cars ───────── */
function Fleet({ cars, active, now, go, reload }) {
  const { t } = useI18n()
  const { owner } = useOwner()
  const [f, setF] = useState('all')
  const [q, setQ] = useState('')
  const rentalOf = (id) => active.find((b) => b.carId === id)
  const stateOf = (c) => (rentalOf(c.id) ? 'rented' : c.status === 'maintenance' ? 'garage' : 'free')
  const count = (x) => cars.filter((c) => stateOf(c) === x).length
  const soon = active.filter((b) => new Date(b.endsAt) - now <= REMIND_WINDOW).length
  const shown = cars
    .filter((c) => (f === 'all' || stateOf(c) === f) && (!q || `${c.name} ${c.plate || ''}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, z) => ['free', 'rented', 'garage'].indexOf(stateOf(a)) - ['free', 'rented', 'garage'].indexOf(stateOf(z)))

  return (
    <>
      <div className={s.kpis}>
        <button type="button" className={s.kpi} onClick={() => setF('free')}><small>{t('Available')}</small><b><CountUp value={count('free')} /></b></button>
        <button type="button" className={s.kpi} onClick={() => setF('rented')}><small>{t('Rented out')}</small><b><CountUp value={count('rented')} /></b></button>
        <button type="button" className={s.kpi} onClick={() => (owner ? go('returns') : setF('rented'))}><small>{t('Back within 7 days')}</small><b><CountUp value={soon} /></b></button>
        <div className={s.kpi}><small>{t('In the garage')}</small><b><CountUp value={count('garage')} /></b></div>
      </div>
      <div className={s.tools}>
        <div className={s.chips} role="group" aria-label={t('Show')}>
          {[['all', 'All'], ['free', 'Available'], ['rented', 'Rented'], ['garage', 'Garage']].map(([v, l]) => (
            <Chip key={v} tone="lime" group="fleet" selected={f === v} onClick={() => setF(v)}>{t(l)}</Chip>
          ))}
        </div>
        <label className={s.search}>
          <Search aria-hidden="true" />
          <span className="sr-only">{t('Find a car')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Car or plate')} />
        </label>
      </div>
      {shown.length ? (
        <div className={`${s.grid} stagger`}>
          {shown.map((c) => <CarTile key={c.id} car={c} rental={rentalOf(c.id)} state={stateOf(c)} now={now} go={go} reload={reload} />)}
        </div>
      ) : <Empty title={t('No cars here')} text={t('Try another filter.')} />}
    </>
  )
}

function CarTile({ car, rental, state, now, go, reload }) {
  const { t, money } = useI18n()
  const { owner } = useOwner()
  const src = car.photos?.[0]
  return (
    <article className={`${s.tile}${state === 'garage' ? ' ' + s.off : ''}`}>
      <div className={s.photo}>
        {src && <img {...imgProps(src, '280px')} alt="" loading="lazy" />}
        {state !== 'free' && <span className={s.sticker}>{state === 'rented' ? t('RENTED') : t('GARAGE')}</span>}
        {car.plate && <span className={s.plate}>{car.plate}</span>}
      </div>
      <div className={s.tileBody}>
        <div className={s.nameRow}>
          <b className={s.carName}>{car.model || car.name}</b>
          <span className={s.ppd}>{money(priceOf(car).amount)}<small>{t(priceOf(car).unit)}</small></span>
        </div>
        {state === 'free' && <p className={s.stateLine}><i className={s.dotFree} />{t('Available now')}</p>}
        {state === 'garage' && <p className={s.stateLine}><i className={s.dotOff} />{owner ? t('In the garage (change it in Edit the car menu)') : t('In the garage')}</p>}
        {rental && <Renter b={rental} now={now} go={go} />}
        <div className={s.actions}>
          {state === 'free' && <Button size="md" full icon={<KeyRound />} onClick={() => go('rent', { car: String(car.id) })}>{t('Rent out')}</Button>}
          {rental && inReminderWindow(rental, now) && <RemindButtons b={rental} reload={reload} />}
          {rental && <ReturnButton b={rental} reload={reload} />}
        </div>
      </div>
    </article>
  )
}

function Renter({ b, now, go }) {
  const { t, dayTime } = useI18n()
  const { owner } = useOwner()
  const nav = useNavigate()
  const left = new Date(b.endsAt) - now
  return (
    <div className={s.renter}>
      <p className={s.who}>
        <b>{b.customer?.name || t('Customer')}</b><span className={s.src}>{b.hasApp ? t('Has the app') : t('Walk-in')}</span>
        {b.hasApp && go && <button type="button" className={s.docLink} onClick={() => (owner ? go('people', { q: b.customer?.name || '' }) : nav(`/staff/rental/${b.id}`))}><FileText aria-hidden="true" />{t('ID & licence')}</button>}
        <Link className={s.docLink} to={`/staff/rental/${b.id}`}><FileSignature aria-hidden="true" />{t('Contract')}</Link>
      </p>
      {b.customer?.phone && <a href={telLink(b.customer.phone)} className={s.phone} dir="ltr"><Phone aria-hidden="true" />{b.customer.phone}</a>}
      <p className={s.back}>
        {t('Back {time}', { time: dayTime(b.endsAt) })}
        <span className={left < 0 ? s.late : s.left}>{left < 0 ? t('{t} late', { t: span(left, t) }) : t('in {t}', { t: span(left, t) })}</span>
      </p>
    </div>
  )
}

/** Car came back: walk-ins in two taps; app bookings go through the full return check */
function ReturnButton({ b, reload }) {
  const { t } = useI18n()
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  if (!b.walkin) return <Button size="md" variant="glass" full to={`/staff/return/${b.id}`} icon={<Check />}>{t('Check returned car')}</Button>
  if (!ask) return <Button size="md" variant="glass" full icon={<Check />} onClick={() => setAsk(true)}>{t('Car returned')}</Button>
  async function yes() {
    setBusy(true); setErr('')
    try { await api.quickReturn(b.id); reload() } catch (e) { setErr(e.message); setBusy(false) }
  }
  return (
    <div className={s.confirm} role="group" aria-label={t('Is the car back?')}>
      <Button size="md" full loading={busy} onClick={yes}>{t('Yes, it is back')}</Button>
      <Button size="md" variant="glass" onClick={() => setAsk(false)} disabled={busy}>{t('Cancel')}</Button>
      {err && <p className={s.err} role="alert">{err}</p>}
    </div>
  )
}

/** App customers: reminders arrive in the app on their own; staff can send one now, and WhatsApp is optional */
function RemindButtons({ b, reload }) {
  const { t } = useI18n()
  const [sent, setSent] = useState(false)
  const [err, setErr] = useState('')
  if (!b.hasApp) return <WaButton b={b} reload={reload} />
  async function inApp() {
    setErr('')
    try {
      const id = await api.sendNotice({ customerId: b.customer?.id || b.customerId, bookingId: b.id, kind: 'return_reminder', data: { car: b.car?.model || b.car?.name, endsAt: b.endsAt } })
      api.pushNotice(id) // also on their phone if they turned notifications on
      try { await api.markReminded(b.id) } catch { /* fine */ }
      setSent(true); reload()
    } catch (e) { setErr(e.message) }
  }
  return (
    <div className={s.remindPair}>
      <Button size="md" full variant="glass" icon={sent ? <Check /> : <Bell />} onClick={inApp} disabled={sent}>{sent ? t('Sent to their app') : t('Send to their app now')}</Button>
      <WaButton b={b} reload={reload} optional />
      {err && <p className={s.err} role="alert">{err}</p>}
    </div>
  )
}

/** WhatsApp reminder in the customer's language; remembers when it was sent (next one 3 hours later) */
function WaButton({ b, reload, full = true, optional = false }) {
  const { t } = useI18n()
  const due = staffReminder(b).due
  async function send() {
    window.open(reminderLink(b), '_blank', 'noopener')
    try { await api.markReminded(b.id) } catch { /* the message still went out */ }
    reload()
  }
  return (
    <Button size="md" full={full} variant={due ? 'primary' : 'glass'} className={due ? s.waDue : ''} icon={<WhatsAppIcon green={!due} />} onClick={send} disabled={!b.customer?.phone}>
      {optional ? t('WhatsApp too') : due ? t('Send reminder') : t('Remind again')}
    </Button>
  )
}

/* ───────── New rental: one step at a time ───────── */
const STEPS = ['Customer', 'Car', 'Return and price', 'ID and licence', 'Check and sign']

function RentForm({ cars, active, now, go, reload }) {
  const { t, money, dayTime } = useI18n()
  const [params, setParams] = useSearchParams()
  const busyIds = new Set(active.map((b) => b.carId))
  const free = cars.filter((c) => c.status !== 'maintenance' && !busyIds.has(c.id))
  const out = cars.filter((c) => busyIds.has(c.id)) // shown after the free ones with the sticker; can't be picked
  const [carId, setCarId] = useState(() => { const c = +params.get('car'); return free.some((x) => x.id === c) ? c : null })
  // the customer: someone who signed up in the app (linked → in-app reminders) or a walk-in without the app
  const people = useLoad(() => api.people(), [], 10e3)
  const customers = (people.data || []).filter((p) => !p.blocked) // anyone with an account (staff can rent too)
  const [who, setWho] = useState(null)
  const [mode, setMode] = useState(() => (params.get('cust') ? 'app' : null)) // null = not asked yet
  const [find, setFind] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [lang, setLang] = useState('ku')
  useEffect(() => { const id = params.get('cust'); if (id && !who) { const p = customers.find((x) => x.id === id); if (p) setWho(p) } }, [people.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const matches = find.trim().length < 2 ? [] : customers
    .filter((p) => `${p.fullName} ${p.phone} ${p.email}`.toLowerCase().includes(find.trim().toLowerCase()))
    .slice(0, 6)
  const [date, setDate] = useState(() => ymd(new Date(Date.now() + DAY)))
  const [hour, setHour] = useState('10:00')
  const [ppd, setPpd] = useState('')
  const [total, setTotal] = useState('')
  const [area, setArea] = useState('city')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  const [tried, setTried] = useState(0) // each failed Continue: the wrong field shakes again
  const [done, setDone] = useState(null)
  // hand-over lock: the ID and licence verified (or photographed here now) + staff tick that the real card matches
  const [docState, setDocState] = useState('none')
  const [desk, setDesk] = useState({})
  const [cardOk, setCardOk] = useState(false)
  const [fuel, setFuel] = useState('')
  const [km, setKm] = useState('')
  const [signing, setSigning] = useState(false)
  const made = useRef({}) // what is already saved, so trying again never rents the car out twice
  useEffect(() => { setDocState('none'); setDesk({}); setCardOk(false) }, [who?.id, mode])
  const car = free.find((c) => c.id === carId)

  useEffect(() => { if (car) { setPpd(String(car.pricePerDay)); setTotal('') } }, [carId]) // eslint-disable-line react-hooks/exhaustive-deps

  const ends = new Date(`${date}T${hour || '10:00'}`)
  const days = ends - now > 0 ? rentalDays(new Date(now), ends) : 0
  const monthly = isMonthly(car?.specs)
  const auto = rentFor({ pricePerDay: +ppd || 0, days, specs: car?.specs, area })

  const app = mode === 'app'
  const deskReady = DOC_KINDS.every((k) => desk[k])
  const docsOk = (app && docState === 'verified') || deskReady
  const kmOut = km.replace(/\D/g, '') ? +km.replace(/\D/g, '') : null
  const price = total !== '' ? +total : auto

  /** What is still missing in a step ('' = the step is done) */
  function problem(n) {
    if (n === 1) {
      if (!mode) return 'Choose if the customer has the app or not.'
      if (app && !who) return 'Search and pick the customer, or choose New walk-in.'
      if (!app && !name.trim()) return 'Add the customer’s name.'
      if ((app ? who.phone || '' : phone).replace(/\D/g, '').length < 9) return app ? 'This customer has no phone number in the app yet.' : 'Add a phone number, like 0750 123 4567.'
    }
    if (n === 2 && !car) return 'Choose the car first.'
    if (n === 3 && !(ends - Date.now() > 30 * 60e3)) return 'Pick a return time later than now.'
    if (n === 4 && !docsOk) return 'The ID and licence must be verified first.'
    if (n === 4 && !cardOk) return 'Tick that the real card matches the photos.'
    return ''
  }

  // The step is in the address, so the browser's Back goes one step back. Never past a step that isn't done.
  const [far, setFar] = useState(1) // the furthest step opened so far
  const firstOpen = [1, 2, 3, 4].find((n) => problem(n)) || STEPS.length
  const asked = +params.get('step') || 1
  const step = Math.max(1, Math.min(asked, far, firstOpen))
  const heading = useRef(null)
  const lastStep = useRef(step)
  const moveDir = useRef(1) // 1 = going forward, -1 = going back (the next step card slides in from that side)
  if (lastStep.current !== step) moveDir.current = step > lastStep.current ? 1 : -1
  function goStep(n, replace = false) {
    setErr(''); setFar((f) => Math.max(f, n))
    setParams((p) => { const q = new URLSearchParams(p); q.set('step', String(n)); return q }, { replace })
  }
  useEffect(() => { if (!done && asked !== step) goStep(step, true) }, [asked, step, done]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (lastStep.current === step) return
    lastStep.current = step; setErr('')
    window.scrollTo({ top: 0 }); heading.current?.focus({ preventScroll: true })
  }, [step])

  function next(e) {
    e.preventDefault()
    const p = problem(step)
    if (p) { play('error'); setTried((x) => x + 1); return setErr(t(p)) }
    play('next')
    if (step < STEPS.length) return goStep(step + 1)
    setErr(''); setSigning(true)
  }

  // runs when the customer has signed: rent the car out, fuel + km, the desk photos; the contract is saved after this
  async function prepare() {
    const m = made.current
    if (!m.b) {
      m.b = await api.rentOut({
        carId: car.id, endsAt: ends.toISOString(), total: price, note,
        ...(app ? { customerId: who.id, name: who.fullName, phone: who.phone, lang: who.language || 'en' } : { name: name.trim(), phone: phone.trim(), lang }),
      })
    }
    if (!m.info && (fuel || kmOut)) { await api.setHandoverInfo(m.b.id, { fuelOut: fuel, kmOut }); m.info = true }
    if (!m.docs && deskReady && !(app && docState === 'verified')) {
      await api.deskSaveDocs(app ? { customerId: who.id, photos: desk } : { bookingId: m.b.id, photos: desk })
      m.docs = true
    }
    return { ...m.b, fuelOut: fuel || m.b.fuelOut, kmOut: kmOut ?? m.b.kmOut }
  }
  const draftInfo = car && days > 0 && {
    customerName: app ? who?.fullName : name.trim(), customerPhone: app ? who?.phone : phone.trim(),
    car: car.model || car.name, plate: car.plate || '', startsAt: new Date(now).toISOString(), endsAt: ends.toISOString(),
    price, deposit: DEPOSIT, addons: '', fuelOut: fuel ? t(fuel) : '', kmOut,
  }

  if (done) {
    return (
      <section className={`${s.card} ${s.doneCard} stagger`} aria-live="polite">
        <DoneMark />
        <h2>{t('{car} is rented out', { car: done.car?.model || done.car?.name })}</h2>
        <p>{t('{name} · back {time}', { name: done.customer?.name, time: dayTime(done.endsAt) })}</p>
        <p className="faint small">{done.hasApp
          ? t('It shows as RENTED in the app and in their bookings. Reminders arrive in their app from a week before the return.')
          : t('It shows as RENTED in the app. WhatsApp reminders start a week before the return.')}</p>
        <div style={{ width: '100%' }}><ContractFiles bookingId={done.id} phone={done.customer?.phone} emptyText={t('The contract is not signed yet. Open the rental to sign it.')} /></div>
        <div className={s.row}>
          <Button size="md" variant="glass" icon={<FileSignature />} to={`/staff/rental/${done.id}`}>{t('Open the rental')}</Button>
          <Button size="md" onClick={() => go('rent', { n: String(Date.now()) })}>{t('Rent out another car')}</Button>
          <Button size="md" variant="glass" onClick={() => go('cars')}>{t('See all cars')}</Button>
        </div>
      </section>
    )
  }

  const pickedName = app ? who?.fullName : name.trim()
  const shown = (find.trim().length < 2 ? [...customers].sort((a, z) => String(z.createdAt).localeCompare(String(a.createdAt))) : matches).slice(0, 6)
  const carTile = (c, isOut) => (
    <button key={c.id} type="button" role="radio" aria-checked={carId === c.id} disabled={isOut}
      className={`${s.pickTile}${carId === c.id ? ' ' + s.picked : ''}${isOut ? ' ' + s.pickOut : ''}`} data-sound="select" onClick={() => { setCarId(c.id); setErr('') }}>
      <span className={s.pickPhoto}>
        {c.photos?.[0] && <img {...imgProps(c.photos[0], '200px')} alt="" loading="lazy" />}
        {isOut && <span className={s.sticker}>{t('RENTED')}</span>}
        {c.plate && <span className={s.pickPlate}>{c.plate}</span>}
      </span>
      <b>{c.model || c.name}</b>
      <small>{isOut ? (c.back ? t('Back {time}', { time: dayTime(c.back) }) : '') : <><bdi>{money(priceOf(c).amount)}</bdi>{t(priceOf(c).unit)}</>}</small>
      {carId === c.id && <span className={s.tick}><Check aria-hidden="true" /></span>}
    </button>
  )

  const title = (text, extra) => <h2 ref={heading} tabIndex={-1} className={s.stepTitle}>{text}{extra}</h2>
  const review = [
    { n: 1, label: 'Customer', main: pickedName, sub: [app ? who?.phone : phone.trim(), app ? t('Has the app') : t('Walk-in')] },
    { n: 2, label: 'Car', main: car?.model || car?.name, sub: [car?.year, car?.plate] },
    { n: 3, label: 'Return and price', main: days > 0 ? dayTime(ends) : '', sub: [t('{n} days', { n: days }), `${t('Total')} ${money(price)}`, `${t('Deposit')} ${money(DEPOSIT)}`, fuel && `${t('Fuel')} ${t(fuel)}`, kmOut !== null && `${kmOut} km`, note.trim()] },
    { n: 4, label: 'ID and licence', main: app && docState === 'verified' ? t('Verified') : t('Photographed at the desk'), sub: [t('I checked the real card matches the photos')] },
  ]

  return (
    <form className={s.rentFlow} style={{ '--dir': moveDir.current }} onSubmit={next} noValidate>
      <RentSteps step={step} reach={Math.min(far, firstOpen)} isDone={(n) => n < far && n < STEPS.length && !problem(n)} onPick={goStep} />

      {step === 1 && (
        <section className={`${s.card} ${s.stepCard}`}>
          {title(t('Does the customer have the app?'))}
          <div className={`${s.askRow} stagger`} role="radiogroup" aria-label={t('Does the customer have the app?')}>
            {[['app', 'Has the app', 'Find them by name or phone', Smartphone], ['walkin', 'New walk-in', 'Type their name and phone', UserPlus]].map(([v, l, hint, Icon]) => (
              <button key={v} type="button" role="radio" aria-checked={mode === v} className={`choice${mode === v ? ' on' : ''}`} onClick={() => { setMode(v); setErr('') }}>
                <span className="ico"><Icon aria-hidden="true" /></span>
                <span className="grow"><b>{t(l)}</b><small className={s.askHint}>{t(hint)}</small></span>
                <span className={`check${mode === v ? ' on' : ''}`}><Check aria-hidden="true" /></span>
              </button>
            ))}
          </div>
          {mode === 'app' && (who ? (
            <div className={s.person}>
              <div className={s.personHead}>
                <Avatar name={who.fullName} />
                <span className={s.personText}><b>{who.fullName || t('No name yet')}</b><small dir="ltr">{who.phone || t('No phone')}{who.email ? ' · ' + who.email : ''}</small></span>
                <button type="button" className={s.clear} aria-label={t('Pick someone else')} title={t('Pick someone else')} onClick={() => setWho(null)}><X aria-hidden="true" /></button>
              </div>
              <p className={s.appNote}><Bell aria-hidden="true" />{t('Reminders go to their app automatically. WhatsApp is optional.')}</p>
            </div>
          ) : (
            <div className={s.finder}>
              <label className={s.search}>
                <Search aria-hidden="true" />
                <span className="sr-only">{t('Find a customer')}</span>
                <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('Name, phone or email')} autoComplete="off" />
              </label>
              {people.loading && !people.data ? <p className={s.faint}>{t('Loading customers…')}</p> : (
                <>
                  <p className={s.faint}>{find.trim().length < 2 ? t('{n} people have an account. Type 2 letters to search.', { n: customers.length }) : !matches.length ? t('No one found. Choose New walk-in to type their details.') : null}</p>
                  {shown.length > 0 && (
                    <ul className={s.results}>
                      {shown.map((p) => (
                        <li key={p.id}><button type="button" data-sound="select" onClick={() => { setWho(p); setErr('') }}>
                          <Avatar name={p.fullName} />
                          <span className={s.personText}><b>{p.fullName || t('No name yet')}</b><small dir="ltr">{p.phone || p.email}</small></span>
                        </button></li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          ))}
          {mode === 'walkin' && (
            <div className={s.fieldsRow}>
              <Field label={t('Full name')} id="wname">
                <input id="wname" className="input" aria-invalid={!!err && step === 1 && !name.trim()} key={`n${tried}`} value={name} onChange={(e) => { setName(e.target.value); setErr('') }} autoComplete="off" placeholder="Ahmed Karim" />
              </Field>
              <Field label={t('Phone (WhatsApp)')} id="wphone">
                <input id="wphone" className="input" aria-invalid={!!err && step === 1 && !!name.trim() && phone.replace(/\D/g, '').length < 9} key={`p${tried}`} type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => { setPhone(e.target.value); setErr('') }} autoComplete="off" placeholder="0750 123 4567" />
              </Field>
              <Field label={t('Reminder language')} id="wlang">
                <select id="wlang" className="input" value={lang} onChange={(e) => setLang(e.target.value)}>
                  {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
                </select>
              </Field>
            </div>
          )}
        </section>
      )}

      {step === 2 && (
        <section>
          <header className={s.stepHead}>{title(t('Choose the car'), <small>{t('{n} available', { n: free.length })}</small>)}</header>
          {!free.length && <Empty title={t('Every car is out')} text={t('Mark a car as returned first.')} />}
          {free.length > 0 && <div className={`${s.pickGrid} stagger`} role="radiogroup" aria-label={t('Car')}>{free.map((c) => carTile(c, false))}</div>}
          {out.length > 0 && (
            <>
              <h3 className={s.subHead}>{t('Rented out')} <small>{out.length}</small></h3>
              <div className={s.pickGrid}>{out.map((c) => carTile(c, true))}</div>
            </>
          )}
        </section>
      )}

      {step === 3 && (
        <section className={`${s.card} ${s.stepCard}`}>
          {title(t('Return and price'))}
          <div className={s.fieldsRow}>
            <Field label={t('Return date')} id="wdate">
              <input id="wdate" className="input" type="date" min={ymd(new Date())} value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
            </Field>
            <Field label={t('Return time')} id="whour">
              <input id="whour" className="input" type="time" step="900" value={hour} onChange={(e) => { setHour(e.target.value); setErr('') }} />
            </Field>
            {monthly && (
              <Field label={t('Monthly price')} id="warea">
                <select id="warea" className="input" value={area} onChange={(e) => setArea(e.target.value)}>
                  <option value="city">{t('Inside the city')}</option>
                  <option value="outside">{t('Outside the city')}</option>
                </select>
              </Field>
            )}
            <Field label={monthly ? t('Extra day after the month ($)') : t('Price per day ($)')} id="wppd">
              <input id="wppd" className="input" type="number" inputMode="decimal" min="0" value={ppd} onChange={(e) => setPpd(e.target.value)} />
            </Field>
            <Field label={t('Total ($)')} hint={days ? t('{n} days', { n: days }) : ''} id="wtotal">
              <input id="wtotal" className="input" type="number" inputMode="decimal" min="0" value={total} placeholder={String(auto)} onChange={(e) => setTotal(e.target.value)} />
            </Field>
          </div>
          <div className={s.fieldsRow}>
            <Field label={t('Fuel when it leaves')} id="wfuel">
              <select id="wfuel" className="input" value={fuel} onChange={(e) => setFuel(e.target.value)}>
                <option value="">—</option>
                {FUELS.map((f) => <option key={f} value={f}>{t(f)}</option>)}
              </select>
            </Field>
            <Field label={t('Km when it leaves')} id="wkm">
              <input id="wkm" className="input" inputMode="numeric" dir="ltr" value={km} onChange={(e) => setKm(e.target.value)} placeholder={t('e.g. 24310')} />
            </Field>
          </div>
          <Field label={t('Note')} hint={t('(optional)')} id="wnote">
            <input id="wnote" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Deposit, ID kept, fuel level…')} />
          </Field>
        </section>
      )}

      {step === 4 && (
        <section className={`${s.card} ${s.stepCard}`}>
          {title(t('ID and licence'), <small>{pickedName}</small>)}
          <div className={s.personDocs}>
            {app && <DocsCheck customerId={who.id} startOpen wide onState={setDocState} />}
            {!(app && docState === 'verified') && (
              <div className={cs.gate}>
                <p className="small">{app ? t('Not verified yet. Check them in Verifications, or photograph the real cards here.') : t('Photograph the front and back of the national ID and the driving licence.')}</p>
                <DeskPhotos photos={desk} setPhotos={setDesk} />
              </div>
            )}
            <CardMatch on={cardOk && docsOk} disabled={!docsOk} onChange={(on) => { setCardOk(on); setErr('') }} />
          </div>
        </section>
      )}

      {step === 5 && (
        <section className={`${s.card} ${s.stepCard}`}>
          {title(t('Check and sign'))}
          <p className={s.faint}>{t('Check everything with the customer, then sign the contract.')}</p>
          <ul className={`${s.review} stagger`}>
            {review.map((r) => (
              <li key={r.n}>
                <span className={s.reviewText}><small>{t(r.label)}</small><b>{r.main}</b><span>{r.sub.filter(Boolean).map((x, i) => <bdi key={i}>{x}</bdi>)}</span></span>
                <button type="button" className={s.act} onClick={() => goStep(r.n)} aria-label={`${t('Edit')}: ${t(r.label)}`}>{t('Edit')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={s.actionBar}>
        <span className={s.barCar}>{car?.photos?.[0] ? <img {...imgProps(car.photos[0], '120px')} alt="" /> : <Car aria-hidden="true" />}</span>
        <span className={s.barText}>
          <b>{car ? car.model || car.name : pickedName || t('New rental')}</b>
          {err ? <em key={tried} className={s.err} role="alert">{err}</em>
            : step === 4 && problem(4) ? <span className={cs.locked}><Lock aria-hidden="true" />{!docsOk ? t('Locked until the ID and licence are verified') : t('Locked until you tick that the real card matches')}</span>
              : <small>{[car && pickedName, car && days > 0 && step > 2 && t('until {time}', { time: dayTime(ends) })].filter(Boolean).join(' · ') || t('Step {n} of {m}', { n: step, m: STEPS.length })}</small>}
        </span>
        {car && days > 0 && step > 2 && <span className={s.barTotal}><small>{t('Total')}</small><b key={price}>{money(price)}</b></span>}
        <span className={s.barBtns}>
          {step > 1 && <Button variant="glass" data-sound="back" onClick={() => goStep(step - 1, true)}>{t('Back')}</Button>}
          <Button type="submit" data-sound="none" icon={step === STEPS.length ? <FileSignature /> : undefined}>{step === STEPS.length ? t('Contract and signature') : t('Continue')}</Button>
        </span>
      </div>
      {signing && draftInfo && (
        <ContractSign info={draftInfo} prepare={prepare} action={t('Sign and rent out')}
          onSigned={async (b) => { setSigning(false); setDone(b); reload() }}
          onClose={(b) => { setSigning(false); if (b) { setDone(b); reload() } }} />
      )}
    </form>
  )
}

/** Big green tick when the car is rented out: pops in, draws itself, a ring spreads out; with the success sound */
function DoneMark() {
  useEffect(() => { play('success') }, [])
  return <span className={s.doneIcon}><Check aria-hidden="true" /></span>
}

/** The five steps on top: a tick when done; a step that was opened before can be tapped to go back to it */
function RentSteps({ step, reach, isDone, onPick }) {
  const { t } = useI18n()
  return (
    <ol className={s.steps}>
      {STEPS.map((label, i) => {
        const n = i + 1, here = n === step, ok = !here && isDone(n)
        return (
          <li key={label} style={{ '--i': i }} className={`${here ? s.stepHere : ''}${ok ? ' ' + s.stepOk : ''}${n <= step ? ' ' + s.stepReached : ''}`}>
            <button type="button" data-sound="back" disabled={!here && n > reach} aria-current={here ? 'step' : undefined} onClick={() => !here && onPick(n)}>
              <span className={s.stepNo} aria-hidden="true">{ok ? <Check /> : n}</span>
              <span className={s.stepLabel}>{t(label)}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** Round photo stand-in: the first letters of the name on a soft colour that stays the same for each person */
const TINTS = ['#2f5fd0', '#1f8a5b', '#b7791f', '#b8466e', '#6b4fc4', '#13808f']
function Avatar({ name = '', size }) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase()
  const c = TINTS[[...name].reduce((x, ch) => x + ch.charCodeAt(0), 0) % TINTS.length]
  return <span className={s.avatar} style={{ '--c': c, ...(size ? { '--s': size + 'px' } : {}) }} aria-hidden="true">{letters}</span>
}

/* ───────── Returns & reminders ───────── */
function Returns({ active, now, reload, go }) {
  const { t } = useI18n()
  const sorted = [...active].sort((a, z) => a.endsAt.localeCompare(z.endsAt))
  const dueNow = sorted.filter((b) => staffReminder(b, now).due)
  const week = sorted.filter((b) => inReminderWindow(b, now) && !staffReminder(b, now).due)
  const later = sorted.filter((b) => !inReminderWindow(b, now))
  return (
    <>
      <p className={s.note}>
        <BellRing aria-hidden="true" />
        {t('From a week before the return time, renters are reminded every 3 hours. Customers with the app get them in the app automatically (WhatsApp is optional). For walk-ins without the app, tap Send reminder to send it on WhatsApp.')}
      </p>
      {!sorted.length && <Empty title={t('No cars are out right now')} text={t('Rent a car out and it shows up here.')} action={<Button size="md" onClick={() => go('rent')}>{t('New rental')}</Button>} />}
      {[[t('WhatsApp reminder due now'), dueNow], [t('Coming back within 7 days'), week], [t('Later'), later]].map(([title, list]) => list.length ? (
        <section key={title} className={s.group} aria-label={title}>
          <h2 className={s.h2}>{title} <small>{list.length}</small></h2>
          <div className={s.rows}>{list.map((b) => <ReturnRow key={b.id} b={b} now={now} reload={reload} go={go} />)}</div>
        </section>
      ) : null)}
    </>
  )
}

function ReturnRow({ b, now, reload, go }) {
  const { t, time, day } = useI18n()
  const r = staffReminder(b, now)
  const inWin = inReminderWindow(b, now)
  return (
    <article className={`${s.rowCard}${r.due ? ' ' + s.dueEdge : ''}`}>
      <span className={s.rowPhoto}>{b.car?.photos?.[0] && <img {...imgProps(b.car.photos[0], '140px')} alt="" loading="lazy" />}</span>
      <div className={s.rowMain}>
        <p className={s.rowCar}><b>{b.car?.model || b.car?.name}</b> <span className={s.plateSm}>{b.car?.plate}</span></p>
        <Renter b={b} now={now} go={go} />
        <p className={s.remind}>
          {r.auto ? t('Reminded in the app every 3 hours · last at {time}', { time: time(r.next) }) : r.due
            ? (b.remindedAt ? t('Last reminder {time} – send the next one', { time: time(b.remindedAt) }) : t('No reminder sent yet'))
            : inWin ? t('Next reminder at {time}', { time: time(r.next) }) : t('Reminders start {day}', { day: day(r.next) })}
          {b.hasApp && <span className={s.inApp}>{t('In-app reminders on')}</span>}
        </p>
      </div>
      <div className={s.rowActions}>
        {inWin && <RemindButtons b={b} reload={reload} />}
        <ReturnButton b={b} reload={reload} />
      </div>
    </article>
  )
}

/* ───────── Customers: everyone who signed up, with their details, ID and licence ───────── */
function People({ all, go, refreshed }) {
  const { t, day, dayTime } = useI18n()
  const [params] = useSearchParams()
  // new accounts show up by themselves within seconds, newest first
  const people = useLoad(() => api.people(), [refreshed], 10e3)
  const docs = useLoad(() => api.allDocuments(), [refreshed], 30e3)
  const [q, setQ] = useState(params.get('q') || '')
  const [f, setF] = useState('all')
  const [open, setOpen] = useState(() => (params.get('q') ? 'first' : null))
  const docsOf = (id) => (docs.data || []).filter((d) => d.customerId === id)
  const stateOf = (id) => { const d = docsOf(id); return d.length === 4 && d.every((x) => x.verified) ? 'ok' : d.some((x) => x.status === 'pending') ? 'check' : d.some((x) => x.status === 'rejected') ? 'rejected' : d.length ? 'some' : 'none' }
  const list = (people.data || [])
    .filter((p) => !q.trim() || `${p.fullName} ${p.phone} ${p.email}`.toLowerCase().includes(q.trim().toLowerCase()))
    .filter((p) => f === 'all' || (f === 'check' ? stateOf(p.id) === 'check' : stateOf(p.id) === 'ok'))
    .sort((a, z) => String(z.createdAt).localeCompare(String(a.createdAt)))
  const openId = open === 'first' ? list[0]?.id : open
  const label = { ok: t('ID & licence verified'), check: t('Photos to check'), rejected: t('Photos rejected'), some: t('{n} of 4 photos'), none: t('No photos yet') }
  const rentalsOf = (id) => all.filter((b) => b.customerId === id && ['active', 'completed'].includes(b.status)).sort((a, z) => z.startsAt.localeCompare(a.startsAt))

  return (
    <>
      <div className={s.tools}>
        <div className={s.chips} role="group" aria-label={t('Show')}>
          {[['all', 'Everyone'], ['check', 'Photos to check'], ['ok', 'Verified']].map(([v, l]) => <Chip key={v} tone="lime" group="people" selected={f === v} onClick={() => setF(v)}>{t(l)}</Chip>)}
        </div>
        <label className={s.search}>
          <Search aria-hidden="true" />
          <span className="sr-only">{t('Find a customer')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, phone or email')} />
        </label>
      </div>
      <ErrorNote error={people.error} onRetry={people.reload} />
      {people.loading && !people.data ? <Loading rows={3} /> : list.length ? (
        <div className={s.peopleGrid}>
          {list.map((p) => {
            const st = stateOf(p.id), rentals = rentalsOf(p.id), b = rentals.find((x) => x.status === 'active'), isOpen = openId === p.id
            const late = b && new Date(b.endsAt) < new Date()
            return (
              <article key={p.id} className={`${s.pcard}${isOpen ? ' ' + s.pcardOpen : ''}`}>
                <header className={s.pHead}>
                  <Avatar name={p.fullName} size={48} />
                  <span className={s.pName}>
                    <b>{p.fullName || t('No name yet')}</b>
                    <small>{t('Signed up {day}', { day: day(p.createdAt) })}</small>
                  </span>
                  {p.role !== 'customer' && <span className={s.roleTag}>{t(p.role)}</span>}
                </header>
                <ul className={s.pInfo}>
                  <li><Phone aria-hidden="true" />{p.phone ? <a href={telLink(p.phone)} dir="ltr">{p.phone}</a> : <span className={s.faint}>{t('No phone')}</span>}</li>
                  {p.email && <li><Mail aria-hidden="true" /><span dir="ltr" className={s.ellipsis}>{p.email}</span></li>}
                  <li><IdCard aria-hidden="true" /><span className={`${s.docState} ${s['doc_' + st]}`}>{label[st].replace('{n}', docsOf(p.id).length)}</span></li>
                  <li><Car aria-hidden="true" />{b
                    ? <span className={late ? s.lateText : s.outText}>{t('Has {car}', { car: b.car?.model || b.car?.name })} · {t('Back {time}', { time: dayTime(b.endsAt) })}</span>
                    : rentals.length ? <span>{t('Rentals: {n}', { n: rentals.length })} · {t('Last rental {day}', { day: day(rentals[0].startsAt) })}</span>
                      : <span className={s.faint}>{t('No rentals yet')}</span>}</li>
                </ul>
                <footer className={s.pActions}>
                  <button type="button" className={s.act} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}><IdCard aria-hidden="true" />{isOpen ? t('Hide') : t('ID & licence')}</button>
                  {p.phone && <a className={s.act} href={waLink('', p.phone)} target="_blank" rel="noreferrer"><WhatsAppIcon green />{t('WhatsApp')}</a>}
                  {!b && <button type="button" className={`${s.act} ${s.actMain}`} onClick={() => go('rent', { cust: p.id })}><KeyRound aria-hidden="true" />{t('Rent a car')}</button>}
                </footer>
                {isOpen && <div className={s.docsBox}><DocsCheck key={p.id} customerId={p.id} startOpen /></div>}
              </article>
            )
          })}
        </div>
      ) : <Empty title={t('No customers here')} text={q ? t('Try another name or number.') : t('People who sign up in the app show up here.')} />}
    </>
  )
}

/* ───────── App bookings: today's pick-ups and returns ───────── */
function AppJobs({ all }) {
  const { t, time, day } = useI18n()
  const [when, setWhen] = useState('today')
  const date = new Date(); if (when === 'tomorrow') date.setDate(date.getDate() + 1)
  const jobs = buildJobs(all, date, when === 'today')
  return (
    <>
      <div className={s.chips} role="group" aria-label={t('Day')}>
        {[['today', 'Today'], ['tomorrow', 'Tomorrow']].map(([v, l]) => <Chip key={v} tone="lime" group="when" selected={when === v} onClick={() => setWhen(v)}>{t(l)}</Chip>)}
      </div>
      {jobs.length ? (
        <div className={`${s.grid} stagger`}>
          {jobs.map(({ b, kind, at, doneAt, late }) => (
            <article key={b.id + kind} className={`${s.card} ${s.job}${doneAt ? ' ' + s.jobDone : ''}${late && !doneAt ? ' ' + s.dueEdge : ''}`}>
              <p className={s.jobHead}>
                <b className={s.jobTime}>{time(at)}</b>
                <span className={kind === 'pickup' ? s.kindPick : s.kindRet}>{kind === 'pickup' ? t('PICK-UP') : t('RETURN')}</span>
                {late && !doneAt && <span className={s.late}>{t('Late')}</span>}
              </p>
              <p><b>{b.car?.name}</b> <span className={s.plateSm}>{b.car?.plate}</span></p>
              <p className={s.faint}>{b.customer?.name}{kind === 'return' && !doneAt ? ' · ' + t('due {time}', { time: day(b.endsAt) + ' ' + time(b.endsAt) }) : ''}</p>
              {doneAt
                ? <p className={s.doneLine}>✓ {t('Done at {time}', { time: time(doneAt) })}</p>
                : <Button size="md" full to={kind === 'pickup' ? `/staff/handover/${b.id}` : `/staff/return/${b.id}`}>{kind === 'pickup' ? t('Start handover') : t('Check returned car')}</Button>}
            </article>
          ))}
        </div>
      ) : <Empty title={when === 'today' ? t('No app pick-ups or returns today') : t('None tomorrow yet')} text={t('Bookings made in the app show up here on their day.')} />}
    </>
  )
}

/* ───────── Monthly sales (owner + managers) ───────── */
function Sales({ all }) {
  const { t, money, fmt } = useI18n()
  const today = new Date()
  const months = Array.from({ length: 12 }, (_, i) => new Date(today.getFullYear(), today.getMonth() - 11 + i, 1))
  const [m, setM] = useState(11)
  const sum = (list) => list.reduce((x, b) => x + (b.total || 0), 0)
  const rows = salesOf(all, monthKey(months[m]))
  const total = sum(rows)
  const prev = m > 0 ? sum(salesOf(all, monthKey(months[m - 1]))) : 0
  const change = prev ? Math.round(((total - prev) / prev) * 100) : null
  const daysN = rows.reduce((x, b) => x + rentalDays(b.startsAt, b.endsAt), 0)
  const walk = sum(rows.filter((b) => b.walkin))
  const trend = months.slice(Math.max(0, m - 5), m + 1).map((d) => ({ d, v: sum(salesOf(all, monthKey(d))) }))
  const top = Math.max(1, ...trend.map((x) => x.v))
  const byCar = Object.values(rows.reduce((acc, b) => {
    const k = b.carId
    acc[k] ||= { car: b.car, n: 0, days: 0, sales: 0 }
    acc[k].n += 1; acc[k].days += rentalDays(b.startsAt, b.endsAt); acc[k].sales += b.total || 0
    return acc
  }, {})).sort((a, z) => z.sales - a.sales)

  return (
    <>
      <div className={s.months} role="group" aria-label={t('Month')}>
        {months.map((d, i) => (
          <button key={i} type="button" aria-pressed={m === i} className={m === i ? s.on : ''} onClick={() => setM(i)}>
            <small>{d.getFullYear()}</small><b>{fmt(d, { month: 'short' })}</b>
          </button>
        ))}
      </div>
      <div className={s.kpis}>
        <div className={`${s.kpi} ${s.hero}`}>
          <small>{t('Sales in {month}', { month: fmt(months[m], { month: 'long' }) })}</small>
          <b><CountUp key={m} value={total} format={money} /></b>
          {change !== null && <span className={change >= 0 ? s.up : s.down}>{change >= 0 ? '▲' : '▼'} {Math.abs(change)}% {t('vs last month')}</span>}
        </div>
        <div className={s.kpi}><small>{t('Rentals')}</small><b><CountUp key={m} value={rows.length} /></b></div>
        <div className={s.kpi}><small>{t('Days rented')}</small><b><CountUp key={m} value={daysN} /></b></div>
        <div className={s.kpi}><small>{t('Average per day')}</small><b>{money(daysN ? total / daysN : 0)}</b></div>
      </div>
      <div className={s.salesCols}>
        <section className={s.card} aria-labelledby="trend">
          <h2 id="trend" className={s.h2}>{t('Last 6 months')}</h2>
          <div className={s.bars}>
            {trend.map(({ d, v }, i) => (
              <div key={i} className={`${s.bar}${i === trend.length - 1 ? ' ' + s.barOn : ''}`}>
                <span className={s.barVal}>{money(v)}</span>
                <i style={{ height: `${Math.max(4, (v / top) * 100)}%`, '--i': i }} aria-hidden="true" />
                <small>{fmt(d, { month: 'short' })}</small>
              </div>
            ))}
          </div>
        </section>
        <section className={s.card} aria-labelledby="split">
          <h2 id="split" className={s.h2}>{t('Where the money came from')}</h2>
          {[[t('Booked in the app'), total - walk], [t('Rented at the office'), walk]].map(([l, v]) => (
            <div key={l} className={s.split}>
              <p><span>{l}</span><b>{money(v)}</b></p>
              <span className={s.track}><i style={{ width: `${total ? (v / total) * 100 : 0}%` }} /></span>
            </div>
          ))}
        </section>
      </div>
      <section className={s.card} aria-labelledby="bycar">
        <h2 id="bycar" className={s.h2}>{t('Cars this month')}</h2>
        {byCar.length ? (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>{t('Car')}</th><th>{t('Rentals')}</th><th>{t('Days')}</th><th>{t('Sales')}</th></tr></thead>
              <tbody>
                {byCar.map((x) => (
                  <tr key={x.car?.id || x.car?.name}><td><b>{x.car?.model || x.car?.name}</b> <span className={s.plateSm}>{x.car?.plate}</span></td><td>{x.n}</td><td>{x.days}</td><td><b>{money(x.sales)}</b></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className={s.faint}>{t('No rentals started this month yet.')}</p>}
      </section>
    </>
  )
}
