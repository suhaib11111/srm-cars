import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowUpRight, Bell, Car, Check, CheckCircle2, Clock, Copy, Gift, Heart, Navigation, Star } from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import { Button } from '../../components'
import { CarImage, Empty, ErrorNote, Loading, Screen, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { OFFICE, waLink } from '../../lib/config'
import { bookingCode, DAY, LATE_FEE, LOYALTY_EVERY, loyalty, priceOf } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import { placeLabel } from './Bookings'
import s from './Account.module.css'
import { appUrl } from '../../lib/asset'
import { lastReminderSlot, NOTES_SEEN } from '../../lib/reminders'
import PushCard from '../../components/PushCard'

/* ───────── Saved cars ───────── */
export function Saved() {
  const { t, money } = useI18n()
  const { saved, toggleSaved } = useApp()
  const cars = useLoad(() => api.listCars(), [])
  const list = (cars.data || []).filter((c) => saved.includes(c.id))
  return (
    <Screen wide glow="top">
      <TopBar title={t('Saved cars')} back="/profile" />
      <p className="muted small">{t('{n} cars saved', { n: list.length })}</p>
      {cars.loading && !cars.data ? <Loading rows={2} height={196} /> : list.length ? (
        <div className={s.savedGrid}>
          {list.map((c) => (
            <article key={c.id} className={s.scard}>
              <Link to={`/cars/${c.id}`} className={s.cover} aria-label={c.name} />
              {c.back && <span className={s.stag}>{t('Rented')}</span>}
              <button type="button" className={s.sheart} aria-label={t('Remove {car} from saved', { car: c.name })} onClick={() => toggleSaved(c.id)}><Heart /></button>
              <CarImage car={c} className={s.simg} />
              <b>{c.model}</b>
              <small>{c.year} · {t(c.gearbox)} · {t('{n} seats', { n: c.seats })}</small>
              <div className={s.scardFoot}>
                <strong>{money(priceOf(c).amount)} <span>{t(priceOf(c).unit)}</span></strong>
                <Link to={`/cars/${c.id}`} className={s.sgo} aria-label={t('Book {car}', { car: c.name })}><ArrowUpRight className="flip-rtl" /></Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <Empty title={t('No saved cars yet')} text={t('Tap the heart on any car to keep it here.')} action={<Button size="md" to="/search">{t('Browse cars')}</Button>} />
      )}
      {list.length > 0 && <p className="notice plain"><Heart size={16} aria-hidden="true" /><span className="grow">{t('Tap the heart on any car to save it here')}</span></p>}
    </Screen>
  )
}

/* ───────── Notifications (return countdown + history) ───────── */
function useNow(ms = 30000) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(id) }, [ms])
  return now
}

export function Notifications() {
  const { t, dayTime, money } = useI18n()
  const list = useLoad(() => api.myBookings(), [])
  const sent = useLoad(() => api.myNotices(), []) // messages from the office (e.g. a return reminder sent by staff)
  const now = useNow()
  const all = list.data || []
  const active = all.filter((b) => b.status === 'active').sort((a, b) => a.endsAt.localeCompare(b.endsAt))[0]
  const left = active ? new Date(active.endsAt).getTime() - now : 0
  const late = left < 0

  // Messages built from the customer's bookings, newest first
  const notes = useMemo(() => {
    const out = []
    for (const b of all) {
      const car = b.car?.model || ''
      const code = bookingCode(b.id)
      out.push({ at: b.createdAt, icon: Bell, title: t('Booking request sent'), body: t('{code} · {car}. The office will confirm soon.', { code, car }) })
      if (b.confirmedAt) out.push({ at: b.confirmedAt, icon: CheckCircle2, title: t('Booking confirmed'), body: t('{code} is confirmed. Pay {p} + {d} deposit at pick-up.', { code, p: money(b.total), d: money(b.deposit) }) })
      const pickupNotice = new Date(b.startsAt).getTime() - DAY
      if (b.status === 'confirmed' && pickupNotice < Date.now()) out.push({ at: new Date(pickupNotice).toISOString(), icon: Clock, title: t('Pick-up tomorrow'), body: t('Your car is ready {time}. Bring your ID and licence.', { time: dayTime(b.startsAt) }) })
      if (b.handedOverAt) out.push({ at: b.handedOverAt, icon: Car, title: t('Car handed over'), body: t('Enjoy your trip. Fuel: {f}{km}.', { f: t(b.fuelOut || 'Full'), km: b.kmOut ? ' · ' + t('Mileage {km} km', { km: b.kmOut.toLocaleString('en-US') }) : '' }) })
      if (b.returnedAt) out.push({ at: b.returnedAt, icon: Star, title: t('Thanks for driving with us'), body: b.review ? t('You rated this trip {n} stars.', { n: b.review.rating }) : t('How was the {car}? Tap to rate your trip.', { car }), to: b.review ? null : `/bookings/${b.id}/review` })
      if (b.status === 'cancelled') out.push({ at: b.createdAt, icon: Bell, title: t('Booking cancelled'), body: t('{code} was cancelled. No charge was made.', { code }) })
      if (b.extension?.status === 'approved') out.push({ at: b.extension.createdAt, icon: CheckCircle2, title: t('Extension approved'), body: t('New return time: {time}.', { time: dayTime(b.extension.newEndsAt) }) })
      const slot = lastReminderSlot(b) // every 3 hours from a week before the return time
      if (slot) out.push({ at: slot.toISOString(), icon: Clock, title: t('Return reminder'), body: t('Please return the {car} by {time}.', { car, time: dayTime(b.endsAt) }), warn: Date.now() > new Date(b.endsAt).getTime() })
      if (b.extension?.status === 'declined') out.push({ at: b.extension.createdAt, icon: Bell, title: t('Extension not possible'), body: t('Please return the car at the usual time.'), warn: true })
    }
    for (const n of sent.data || []) {
      out.push(n.kind === 'return_reminder'
        ? { at: n.created_at, icon: Clock, title: t('Return reminder'), body: t('Please return the {car} by {time}.', { car: n.data?.car || '', time: dayTime(n.data?.endsAt) }), warn: Date.now() > new Date(n.data?.endsAt).getTime() }
        : { at: n.created_at, icon: Bell, title: n.title || t('Message from SRM CARS'), body: n.body || '' })
    }
    return out.filter((n) => new Date(n.at).getTime() <= Date.now()).sort((a, b) => b.at.localeCompare(a.at))
  }, [all, sent.data, t, money, dayTime])

  useEffect(() => {
    try { localStorage.setItem(NOTES_SEEN, String(Date.now())) } catch { /* private mode */ }
    if ((sent.data || []).some((n) => !n.read_at)) api.markNoticesRead().catch(() => {})
  }, [notes.length, sent.data])

  const hh = Math.max(0, Math.floor(Math.abs(left) / 3600e3)), mm = Math.max(0, Math.floor((Math.abs(left) % 3600e3) / 60e3))

  return (
    <Screen glow="top">
      <TopBar title={t('Notifications')} />
      <PushCard />
      <ErrorNote error={list.error} onRetry={list.reload} />
      {list.loading && !list.data ? <Loading rows={3} /> : (
        <>
          {active && (
            <section className={`card ${s.returnCard}`}>
              <p className="eyebrow">{late ? t('RETURN TIME HAS PASSED') : t('RETURN TIME IS CLOSE')}</p>
              <p className="muted small">{active.car?.name} · {t('return by')}</p>
              <b style={{ fontSize: 18 }}>{dayTime(active.endsAt)}</b>
              <div className={s.clock} role="timer" aria-label={t('Time left')}>
                <div><b>{String(hh).padStart(2, '0')}</b><small>{t('HOURS')}</small></div>
                <div><b>{String(mm).padStart(2, '0')}</b><small>{t('MINUTES')}</small></div>
              </div>
              {late && <p className="small danger-text">{t('More than 1 hour late means a {f} fee from the deposit.', { f: money(LATE_FEE) })}</p>}
              <p className="small muted">{t('Drop-off')}: {placeLabel(active, t)}</p>
              <div className="grid-2">
                <Button size="md" variant="glass" icon={<Navigation />} onClick={() => window.open(OFFICE.maps, '_blank')}>{t('Directions')}</Button>
                <Button size="md" to={`/bookings/${active.id}/extend`}>{active.extension?.status === 'pending' ? t('Extension sent') : t('Extend')}</Button>
              </div>
            </section>
          )}
          <h2 className="eyebrow" style={{ color: 'var(--text-3)' }}>{t('EARLIER')}</h2>
          {notes.length ? (
            <div className="card">
              {notes.map((n, i) => {
                const body = (<>
                  <span className={`${s.nIco}${n.warn ? ' ' + s.warn : ''}`}><n.icon /></span>
                  <span className="grow"><span className="between"><b>{n.title}</b><small className="tiny faint">{dayTime(n.at)}</small></span><p>{n.body}</p></span>
                </>)
                return n.to ? <Link key={i} to={n.to} className={s.note} style={{ color: 'inherit' }}>{body}</Link> : <div key={i} className={s.note}>{body}</div>
              })}
            </div>
          ) : <Empty title={t('No messages yet')} text={t('Booking updates and return reminders show up here.')} />}
          <p className="notice plain small"><Clock size={16} aria-hidden="true" /><span className="grow">{t('If the car is more than 1 hour late, a {f} fee is taken from the deposit.', { f: money(LATE_FEE) })}</span></p>
        </>
      )}
    </Screen>
  )
}

/* ───────── Extend rental ───────── */
export function Extend() {
  const { id } = useParams()
  const { t, money, dayTime, day } = useI18n()
  const q = useLoad(() => api.getBooking(id), [id])
  const b = q.data
  const busy = useLoad(() => (b ? api.carBusy(b.carId) : []), [b?.carId])
  const extras = useLoad(() => api.listExtras(), [])
  const [n, setN] = useState(1)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  if (q.loading && !b) return <Screen><TopBar /><Loading /></Screen>
  if (!b) return <Screen><TopBar /><ErrorNote error={q.error} /></Screen>

  const end = new Date(b.endsAt).getTime()
  // the next booking of this car limits how long we can extend
  const nextStart = (busy.data || []).map((x) => new Date(x.start).getTime()).filter((x) => x >= end).sort((a, z) => a - z)[0]
  const fits = (k) => !nextStart || end + k * DAY <= nextStart
  const perDayExtras = (extras.data || []).filter((e) => b.extras.includes(e.id) && e.per === 'day')
  const extraPerDay = perDayExtras.reduce((x, e) => x + e.price, 0)
  const rent = n * b.car.pricePerDay, extra = n * extraPerDay
  const pending = b.extension?.status === 'pending'

  async function send() {
    setSending(true); setError(null)
    try { await api.requestExtension(b.id, n); q.reload() } catch (err) { setError(err) } finally { setSending(false) }
  }
  async function cancel() { await api.cancelExtension(b.extension.id); q.reload() }

  return (
    <Screen glow="top">
      <TopBar title={t('Need it longer?')} back={`/bookings/${b.id}`} />
      <div className="car-strip">
        <CarImage car={b.car} />
        <div className="grow"><b>{b.car.name}</b><small>{t('Return now: {time}', { time: dayTime(b.endsAt) })}</small></div>
      </div>

      {pending ? (
        <section className="card lime-edge stack">
          <div className="between"><b style={{ fontSize: 18 }}>{t('Request sent')}</b><span className="status status-confirmed"><Check size={12} /></span></div>
          <p className="small muted">{t('+{n} day(s) · new return {time} · {p}', { n: b.extension.days, time: dayTime(b.extension.newEndsAt), p: money(b.extension.price) })}</p>
          <p className="small">{t("Waiting for approval · usually under 30 min. You'll get a WhatsApp message. Keep the car until then; your return time stays the same until it's approved.")}</p>
          <Button variant="glass" onClick={cancel}>{t('Cancel request')}</Button>
        </section>
      ) : (
        <>
          <h2 style={{ fontSize: 17 }}>{t('How many more days?')}</h2>
          <div className={s.opts} role="radiogroup" aria-label={t('Extra days')}>
            {[1, 2, 3, 4].map((k) => (
              <button key={k} type="button" role="radio" aria-checked={n === k} disabled={!fits(k)} className={`${s.opt}${n === k ? ' ' + s.on : ''}`} onClick={() => setN(k)}>
                <b>+{k}</b><small>{fits(k) ? (k === 1 ? t('day') : t('days')) : t('not free')}</small>
              </button>
            ))}
          </div>
          {nextStart && <p className="notice plain small">{t("This car is free until {date}. After that it's booked by someone else.", { date: day(nextStart) })}</p>}
          <section className="card kv">
            <div><span className="k">{t('New return time')}</span><span className="v">{dayTime(end + n * DAY)}</span></div>
            <div><span className="k">{t('{n} extra day(s) × {p}', { n, p: money(b.car.pricePerDay) })}</span><span className="v">{money(rent)}</span></div>
            {extra > 0 && <div><span className="k">{t('Your extras × {n}', { n })}</span><span className="v">{money(extra)}</span></div>}
            <hr className="divider" />
            <div><span className="k">{t('Extra to pay at return')}</span><span className="v lime-text" style={{ fontSize: 20 }}>{money(rent + extra)}</span></div>
          </section>
          <ErrorNote error={error} />
          <Button full loading={sending} disabled={!fits(n)} onClick={send}>{t('Ask to extend · +{p}', { p: money(rent + extra) })}</Button>
        </>
      )}
    </Screen>
  )
}

/* ───────── Rewards ───────── */
export function Rewards() {
  const { t, fmt } = useI18n()
  const list = useLoad(() => api.myBookings(), [])
  const promos = useLoad(() => api.listPromos(), [])
  const settings = useLoad(() => api.getSettings(), [])
  const [copied, setCopied] = useState(null)
  const l = loyalty(list.data || [])
  const on = settings.data?.loyalty !== false

  async function copy(code) {
    try { await navigator.clipboard.writeText(code) } catch { /* old browser */ }
    setCopied(code); setTimeout(() => setCopied(null), 1600)
  }

  return (
    <Screen glow="top">
      <TopBar title={t('Rewards')} back="/profile" />
      {list.loading && !list.data ? <Loading rows={1} height={190} /> : on && (
        <section className={`card ${s.loyal}`}>
          <p className="eyebrow">{t('LOYALTY')}</p>
          <h2 className="title-md">{t('Every {n}th day is free', { n: LOYALTY_EVERY })}</h2>
          <p className="small muted">{t('{n} more rental day(s) to your next free day', { n: l.left })}</p>
          <div className={s.stamps} role="img" aria-label={t('{a} of {b} days collected', { a: l.stamps, b: LOYALTY_EVERY })}>
            {Array.from({ length: LOYALTY_EVERY }, (_, i) => (
              <span key={i} className={`${s.stamp}${i < l.stamps ? ' ' + s.got : ''}${i === LOYALTY_EVERY - 1 && i >= l.stamps ? ' ' + s.free : ''}`}>
                {i === LOYALTY_EVERY - 1 && i >= l.stamps ? t('FREE') : i < l.stamps ? '✓' : i + 1}
              </span>
            ))}
          </div>
          <div className="between small">
            <span className="row"><Gift size={16} className="lime-text" aria-hidden="true" />{l.freeDays ? t('{n} free day(s) ready to use', { n: l.freeDays }) : t('No free day yet')}</span>
            <span className="muted">{t('{n} days rented', { n: l.days })}</span>
          </div>
        </section>
      )}

      <h2 style={{ fontSize: 17 }}>{t('Promo codes')}</h2>
      {promos.loading && !promos.data ? <Loading rows={2} /> : (promos.data || []).length ? (
        <div className="stack">
          {promos.data.map((p) => (
            <article key={p.code} className="card stack" style={{ gap: 8 }}>
              <div className="between"><b>{t(p.title)}</b><span className={s.code} dir="ltr">{p.code}</span></div>
              <p className="small muted">{t(p.description)}</p>
              <div className="between">
                <small className="faint">{p.validUntil ? t('Until {date}', { date: fmt(p.validUntil, { day: 'numeric', month: 'short' }) }) : t('No end date')}</small>
                <Button size="md" variant={copied === p.code ? 'primary' : 'glass'} icon={copied === p.code ? <Check /> : <Copy />} onClick={() => copy(p.code)}>{copied === p.code ? t('Copied') : t('Copy')}</Button>
              </div>
            </article>
          ))}
        </div>
      ) : <Empty title={t('No promo codes right now')} text={t('New offers show up here.')} />}

      <a className="card between" href={waLink(t('Rent a car in Erbil with SRM CARS: {url}', { url: appUrl() }), '')} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
        <span><b>{t('Invite a friend, you both get $10')}</b><small className="muted" style={{ display: 'block', fontSize: 12 }}>{t('When they finish their first rental')}</small></span>
        <span className="row lime-text small" style={{ fontWeight: 700 }}><WhatsAppIcon green size={18} />{t('Share')}</span>
      </a>
    </Screen>
  )
}

/* ───────── Review ───────── */
const TAGS = ['Clean car', 'On time', 'Friendly staff', 'Good price', 'Smooth ride', 'Easy pick-up']
const WORDS = ['', 'Bad', 'Not great', 'OK', 'Good', 'Excellent!']

export function Review() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, day } = useI18n()
  const { profile } = useApp()
  const q = useLoad(() => api.getBooking(id), [id])
  const b = q.data
  const [r, setR] = useState(0)
  const [tags, setTags] = useState(['Clean car'])
  const [comment, setComment] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => { if (b?.review) { setR(b.review.rating); setTags(b.review.tags || []); setComment(b.review.comment || '') } }, [b?.review])

  if (q.loading && !b) return <Screen><TopBar /><Loading /></Screen>
  if (!b) return <Screen><TopBar /><ErrorNote error={q.error} /></Screen>
  if (b.status !== 'completed') return <Screen><TopBar back={`/bookings/${b.id}`} /><Empty title={t('You can rate this trip after you return the car.')} /></Screen>

  async function post() {
    if (!r) return
    setBusy(true); setError(null)
    try { await api.submitReview(b.id, { rating: r, tags, comment: comment.trim() }); setDone(true) } catch (err) { setError(err) } finally { setBusy(false) }
  }

  if (done) {
    return (
      <Screen glow="top" className="center">
        <div style={{ marginTop: 60 }} className={s.avatarBig}><Check size={40} /></div>
        <h1 className="title-md">{t('Thanks, {name}!', { name: profile?.fullName?.split(' ')[0] || '' })}</h1>
        <p className="muted">{t('Your {n}-star review is now on the {car} page.', { n: r, car: b.car.model })}</p>
        <div className="stack" style={{ marginTop: 'auto' }}>
          <Button full to="/rewards">{t('See my rewards')}</Button>
          <Button full variant="glass" onClick={() => setDone(false)}>{t('Edit my review')}</Button>
          <Button full variant="glass" onClick={() => nav('/home')}>{t('Back to home')}</Button>
        </div>
      </Screen>
    )
  }

  return (
    <Screen glow="top">
      <TopBar title={t('Rate your trip')} back={`/bookings/${b.id}`} />
      <div className="car-strip"><CarImage car={b.car} /><div className="grow"><b>{b.car.name}</b><small>{t('Returned {time}', { time: day(b.returnedAt || b.endsAt) })}{b.occasion ? ' · ' + t(b.occasion) : ''}</small></div></div>
      <div className={s.starsPick} role="radiogroup" aria-label={t('Stars')}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" role="radio" aria-checked={r === i} aria-label={t('{n} stars', { n: i })} className={i <= r ? s.on : ''} onClick={() => setR(i)}>
            <Star fill={i <= r ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      <p className="center lime-text" style={{ fontWeight: 700, minHeight: 20 }}>{t(WORDS[r])}</p>
      <h2 style={{ fontSize: 16 }}>{t('What was good?')}</h2>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {TAGS.map((x) => {
          const on = tags.includes(x)
          return <button key={x} type="button" aria-pressed={on} className={`seg-btn${on ? ' on' : ''}`} style={{ flex: 'none', padding: '0 14px', border: '1px solid var(--glass-border)' }} onClick={() => setTags(on ? tags.filter((y) => y !== x) : [...tags, x])}>{t(x)}</button>
        })}
      </div>
      <label className="field" htmlFor="cm">
        <span className="field-label">{t('Anything to add?')} <small>{t('(optional)')}</small></span>
        <textarea id="cm" className="input" placeholder={t('Tell other customers about the car and the service…')} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
      </label>
      <p className="tiny faint">{t('Your first name and rating show on the car page. Only customers who rented the car can review it.')}</p>
      <ErrorNote error={error} />
      <Button full loading={busy} disabled={!r} onClick={post}>{r ? t('Post review') : t('Tap the stars first')}</Button>
    </Screen>
  )
}
