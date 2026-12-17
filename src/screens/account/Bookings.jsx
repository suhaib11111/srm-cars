import { useState } from 'react'
import PullToRefresh from '../../components/PullToRefresh'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, MapPin, MoreHorizontal, Navigation, Phone, Star, Timer } from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import ContractFiles from '../../components/ContractFiles'
import { Button, IconButton } from '../../components'
import { CarImage, Empty, ErrorNote, Loading, Screen, Segmented, StatusPill, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { askCall, askWhatsApp, OFFICE } from '../../lib/config'
import { bookingCode, rentalDays } from '../../lib/pricing'
import { useLoad } from '../../state/App'
import s from './Account.module.css'

export function placeLabel(b, t) {
  if (b.delivery) return t('Delivery · {a}', { a: b.address || '' })
  return b.pickupPlace && b.pickupPlace !== 'Office' ? t(b.pickupPlace) : t('SRM CARS office')
}

/** My bookings: Upcoming / Active / Past */
export default function MyBookings() {
  const { t } = useI18n()
  const list = useLoad(() => api.myBookings(), [])
  const all = list.data || []
  const groups = {
    upcoming: all.filter((b) => ['pending', 'confirmed'].includes(b.status)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    active: all.filter((b) => b.status === 'active'),
    past: all.filter((b) => ['completed', 'cancelled'].includes(b.status)),
  }
  const [tab, setTab] = useState(null)
  const current = tab || (groups.active.length ? 'active' : 'upcoming')

  return (
    <Screen nav wide glow="top">
      <PullToRefresh onRefresh={list.reload} busy={list.loading} />
      <h1 className="title">{t('My bookings')}</h1>
      <Segmented
        label={t('Bookings')}
        value={current}
        onChange={setTab}
        options={[
          { value: 'upcoming', label: t('Upcoming'), badge: groups.upcoming.length || null },
          { value: 'active', label: t('Active'), badge: groups.active.length || null },
          { value: 'past', label: t('Past') },
        ]}
      />
      <ErrorNote error={list.error} onRetry={list.reload} />
      {list.loading && !list.data ? <Loading rows={3} height={170} /> : (
        <div className="stack grid-cards" style={{ gap: 14 }}>
          {groups[current].map((b) => <BookingCard key={b.id} b={b} onChange={list.reload} />)}
          {!groups[current].length && (
            <Empty
              title={current === 'past' ? t('No past trips yet') : current === 'active' ? t('No car with you right now') : t('No upcoming bookings')}
              text={t('When you rent a car from us, it shows up here.')}
              action={<Button size="md" to="/search">{t('Find a car')}</Button>}
            />
          )}
        </div>
      )}
    </Screen>
  )
}

function BookingCard({ b, onChange }) {
  const { t, day, money, to } = useI18n()
  const nav = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  async function cancel() {
    if (!window.confirm(t('Cancel this booking?'))) return
    setBusy(true); setError(null)
    try { await api.cancelBooking(b.id); onChange() } catch (err) { setError(err) } finally { setBusy(false) }
  }
  return (
    <article className={`card ${s.bcard}`}>
      <div className={s.bTop}>
        <CarImage car={b.car} className={s.bImg} />
        <div className="grow">
          <StatusPill status={b.status} />
          <b className={s.bName}>{b.car?.name}</b>
          <small className="muted">{day(b.startsAt)} {to} {day(b.endsAt)} · {t('{n} days', { n: rentalDays(b.startsAt, b.endsAt) })}</small>
        </div>
      </div>
      <div className="between">
        <span className="row small muted"><MapPin size={16} className="lime-text" aria-hidden="true" />{placeLabel(b, t)}</span>
        <b>{money(b.total)}</b>
      </div>
      <ErrorNote error={error} />
      <div className="grid-2">
        {b.status === 'pending' && <Button size="md" variant="glass" loading={busy} onClick={cancel}>{t('Cancel')}</Button>}
        {b.status === 'confirmed' && <Button size="md" variant="glass" to={`/bookings/${b.id}`}>{t('Get directions')}</Button>}
        {b.status === 'active' && <Button size="md" variant="glass" to={`/bookings/${b.id}/extend`}>{t('Extend')}</Button>}
        {b.status === 'completed' && !b.review && <Button size="md" variant="glass" icon={<Star />} to={`/bookings/${b.id}/review`}>{t('Rate trip')}</Button>}
        {(b.status === 'cancelled' || (b.status === 'completed' && b.review)) && <span />}
        <Button size="md" variant="primary" onClick={() => nav(`/bookings/${b.id}`)}>{t('View details')}</Button>
      </div>
    </article>
  )
}

/** The signed contract, when there is one: View / Download / Share */
function ContractCard({ bookingId }) {
  const { t } = useI18n()
  const list = useLoad(() => api.bookingContracts(bookingId).catch(() => []), [bookingId])
  if (!list.data?.length) return null
  return (
    <section className="card">
      <h2 className={s.h}>{t('Your contract')}</h2>
      <ContractFiles bookingId={bookingId} />
    </section>
  )
}

/** Booking details: status timeline, map, call / WhatsApp, cancel */
export function BookingDetails() {
  const { id } = useParams()
  const { t, money, day, dayTime, to } = useI18n()
  const q = useLoad(() => api.getBooking(id), [id])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const b = q.data
  if (q.loading && !b) return <Screen><TopBar /><Loading rows={3} height={140} /></Screen>
  if (!b) return <Screen><TopBar /><ErrorNote error={q.error || new Error('Booking not found.')} /></Screen>

  const code = bookingCode(b.id)
  const now = Date.now()
  const steps = [
    { title: t('Booking requested'), at: b.createdAt, done: true },
    { title: t('Confirmed by office'), at: b.confirmedAt, done: !!b.confirmedAt },
    { title: t('Car handed over'), at: b.handedOverAt || b.startsAt, done: !!b.handedOverAt },
    { title: t('Car returned'), at: b.returnedAt || b.endsAt, done: !!b.returnedAt },
  ]
  const nextIdx = steps.findIndex((x) => !x.done)
  const freeUntil = new Date(new Date(b.startsAt).getTime() - OFFICE.freeCancelHours * 3600e3)

  async function cancel() {
    if (!window.confirm(t('Cancel this booking?'))) return
    setBusy(true); setError(null)
    try { await api.cancelBooking(b.id); q.reload() } catch (err) { setError(err) } finally { setBusy(false) }
  }

  return (
    <Screen glow="top">
      <TopBar title={t('Booking {code}', { code })} back="/bookings" right={
        <IconButton label={t('Message the office')} icon={<MoreHorizontal />} onClick={askWhatsApp} />
      } />

      <section className={`card ${s.hero}`}>
        <div className="grow">
          <StatusPill status={b.status} />
          <b className={s.bName} style={{ fontSize: 20 }}>{b.car?.name}</b>
          <small className="muted">{day(b.startsAt)} {to} {day(b.endsAt)} · {t('{n} days', { n: rentalDays(b.startsAt, b.endsAt) })}</small>
          <p className={s.heroPrice}><b>{money(b.total)}</b> {t('pay at pick-up')}{b.occasion ? ' · ' + t(b.occasion) : ''}</p>
        </div>
        <CarImage car={b.car} className={s.heroImg} />
      </section>

      {b.extension && b.extension.status !== 'declined' && (
        <p className={`notice${b.extension.status === 'approved' ? '' : ' plain'}`}>
          <Timer size={16} aria-hidden="true" style={{ flex: 'none' }} />
          <span className="grow">{b.extension.status === 'approved'
            ? t('Extension approved: new return {time}', { time: dayTime(b.extension.newEndsAt) })
            : t('Extension requested: +{n} day(s) · {p}. Waiting for the office.', { n: b.extension.days, p: money(b.extension.price) })}</span>
        </p>
      )}

      <section className="card">
        <h2 className={s.h}>{t('Trip status')}</h2>
        <ol className={s.timeline}>
          {steps.map((x, i) => (
            <li key={x.title} className={x.done ? s.done : i === nextIdx && b.status !== 'cancelled' ? s.next : ''}>
              <span className={s.dot} aria-hidden="true">{x.done && <Check />}</span>
              <span><b>{x.title}</b><small>{x.at ? dayTime(x.at) : '—'}</small></span>
            </li>
          ))}
        </ol>
      </section>

      <section className={`card ${s.map}`}>
        <span className={s.pin} aria-hidden="true"><MapPin /></span>
        <div className="between" style={{ position: 'relative' }}>
          <span style={{ color: '#fff' }}><b>{b.delivery ? t('Delivery to you') : t(OFFICE.name)}</b><small style={{ display: 'block', opacity: 0.85 }}>{b.delivery ? b.address : t(OFFICE.address)}</small></span>
          <Button size="md" icon={<Navigation />} onClick={() => window.open(OFFICE.maps, '_blank')}>{t('Directions')}</Button>
        </div>
      </section>

      <div className="grid-2">
        <Button size="md" variant="glass" icon={<Phone />} onClick={askCall}>{t('Call office')}</Button>
        <Button size="md" variant="glass" icon={<WhatsAppIcon green />} onClick={askWhatsApp}>{t('WhatsApp')}</Button>
      </div>

      <ContractCard bookingId={b.id} />

      {b.status === 'active' && <Button full to={`/bookings/${b.id}/extend`}>{t('Need it longer?')}</Button>}
      {b.status === 'completed' && !b.review && <Button full icon={<Star />} to={`/bookings/${b.id}/review`}>{t('Rate your trip')}</Button>}

      {b.status === 'pending' && (
        <div className="stack center">
          <ErrorNote error={error} />
          <button type="button" className={s.cancel} disabled={busy} onClick={cancel}>{t('Cancel booking')}</button>
          {freeUntil > now && <small className="faint">{t('Free cancellation until {time}', { time: dayTime(freeUntil) })}</small>}
        </div>
      )}
      {b.status === 'confirmed' && <p className="small faint center">{t('To cancel a confirmed booking, message the office on WhatsApp.')}</p>}
      {b.status === 'cancelled' && <p className="notice danger">{t('Booking cancelled. No charge was made.')}</p>}
      {b.status === 'completed' && <p className="small faint center">{t('Returned {time}', { time: dayTime(b.returnedAt || b.endsAt) })}</p>}
    </Screen>
  )
}
