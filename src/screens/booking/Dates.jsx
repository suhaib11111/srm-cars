import { useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Building2, ChevronLeft, ChevronRight, Clock, MapPin, Route, Truck } from 'lucide-react'
import { Button } from '../../components'
import { BottomBar, ErrorNote, Field, Loading, Screen, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { DAY, DELIVERY_FEE, isMonthly, MIN_MONTH, monthPrice, rentFor } from '../../lib/pricing'
import { useLoad } from '../../state/App'
import { CarStrip, StepBar, TIMES, useBooking, ymd } from './shared'
import s from './Booking.module.css'

export default function Dates() {
  const { t, money, fmt, monthYear, day } = useI18n()
  const nav = useNavigate()
  const { carId, car, loading, draft, setDraft, startsAt, endsAt, days } = useBooking()
  const busy = useLoad(() => api.carBusy(carId), [carId])
  const today = ymd(new Date())
  const [month, setMonth] = useState(() => { const d = new Date(draft.startDate || Date.now()); d.setDate(1); return ymd(d) })
  const [error, setError] = useState('')

  // Days the car is already taken (pending, confirmed or out)
  const taken = useMemo(() => {
    const set = new Set()
    for (const b of busy.data || []) {
      // the return day stays open: someone else can pick the car up after it comes back
      const endDay = new Date(b.end).setHours(0, 0, 0, 0)
      for (let x = new Date(b.start).setHours(0, 0, 0, 0); x < endDay; x += DAY) set.add(ymd(x))
    }
    return set
  }, [busy.data])

  if (loading && !car) return <Screen><TopBar title={t('Choose dates')} /><Loading /></Screen>
  if (!car) return <Navigate to="/search" replace />

  const pickup = draft.pickupTime || '10:00'
  const back = draft.returnTime || '10:00'
  const delivery = !!draft.delivery

  const first = new Date(month + 'T00:00')
  const lead = first.getDay() // Sunday first, like the design
  const dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => ymd(new Date(first.getFullYear(), first.getMonth(), i + 1)))]
  const weekdays = Array.from({ length: 7 }, (_, i) => fmt(new Date(2026, 10, 1 + i), { weekday: 'narrow' })) // 1 Nov 2026 is a Sunday

  function pick(d) {
    setError('')
    const { startDate: a, endDate: b } = draft
    if (!a || b || d <= a) return setDraft({ startDate: d, endDate: null })
    // the range may not cross a day that is already booked
    for (let x = new Date(a + 'T00:00').getTime() + DAY; x < new Date(d + 'T00:00').getTime(); x += DAY) {
      if (taken.has(ymd(x))) { setError(t('The car is booked on some of those days. Pick other dates.')); return }
    }
    setDraft({ endDate: d })
  }
  const move = (n) => { const d = new Date(month + 'T00:00'); d.setMonth(d.getMonth() + n); setMonth(ymd(d)) }
  const canPrev = month > ymd(new Date(new Date().setDate(1)))
  const monthly = isMonthly(car.specs) // rented by the month: inside or outside the city sets the price
  const tooShort = monthly && days < MIN_MONTH
  const area = draft.details?.area || 'city'
  const setArea = (v) => setDraft({ details: { ...draft.details, area: v } })
  const rent = rentFor({ pricePerDay: car.pricePerDay, days, specs: car.specs, area }) + (delivery ? DELIVERY_FEE : 0)
  const ready = startsAt && endsAt && new Date(endsAt) > new Date(startsAt) && new Date(startsAt) > new Date()

  return (
    <Screen bar glow="top">
      <TopBar title={t('Choose dates')} back={`/cars/${carId}`} />
      <StepBar step={1} />
      <CarStrip car={car} />

      <section className="card">
        <div className={s.monthNav}>
          <button type="button" aria-label={t('Previous month')} disabled={!canPrev} onClick={() => move(-1)}><ChevronLeft className="flip-rtl" /></button>
          <b>{monthYear(first)}</b>
          <button type="button" aria-label={t('Next month')} onClick={() => move(1)}><ChevronRight className="flip-rtl" /></button>
        </div>
        <div className={s.grid} role="grid" aria-label={monthYear(first)}>
          {weekdays.map((w, i) => <span key={i} className={s.wd} aria-hidden="true">{w}</span>)}
          {cells.map((d, i) => {
            if (!d) return <span key={'e' + i} />
            const past = d < today, isTaken = taken.has(d)
            const a = draft.startDate, b = draft.endDate
            const edge = d === a || d === b, inside = a && b && d > a && d < b
            return (
              <button
                key={d}
                type="button"
                className={`${s.day}${edge ? ' ' + s.edge : ''}${inside ? ' ' + s.inside : ''}${isTaken ? ' ' + s.taken : ''}${d === today ? ' ' + s.today : ''}`}
                disabled={past || isTaken}
                aria-pressed={edge || !!inside}
                aria-label={day(d + 'T12:00') + (isTaken ? ' · ' + t('booked') : '')}
                onClick={() => pick(d)}
              >
                {+d.slice(8)}
              </button>
            )
          })}
        </div>
        <p className="tiny faint" style={{ marginTop: 10 }}>
          {!draft.startDate ? t('Tap the pick-up day.') : !draft.endDate ? t('Now tap the return day.') : t('{n} days', { n: days })}
          {taken.size > 0 && ' · ' + t('Crossed-out days are already booked.')}
        </p>
      </section>
      {tooShort && <p className={`notice${days ? ' danger' : ' plain'}`} role="status">{t('This car is rented by the month. Pick a return day at least one month later.')}</p>}
      {error && <p className="notice danger" role="alert">{error}</p>}

      <div className="grid-2">
        <Field label={<><Clock size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2 }} /> {t('Pick-up')} {draft.startDate && '· ' + day(draft.startDate + 'T12:00')}</>} id="pt">
          <select id="pt" className="input" value={pickup} onChange={(e) => setDraft({ pickupTime: e.target.value })}>
            {TIMES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label={<><Clock size={14} aria-hidden="true" style={{ display: 'inline', verticalAlign: -2 }} /> {t('Return')} {draft.endDate && '· ' + day(draft.endDate + 'T12:00')}</>} id="rt">
          <select id="rt" className="input" value={back} onChange={(e) => setDraft({ returnTime: e.target.value })}>
            {TIMES.map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
      </div>

      {monthly && (
        <>
          <h2 className={s.h}>{t('Where will you drive?')}</h2>
          <div className="grid-2">
            {[['city', t('Inside the city'), MapPin], ['outside', t('Outside the city'), Route]].map(([v, l, Icon]) => (
              <button key={v} type="button" className={`choice ${s.place}${area === v ? ' on' : ''}`} aria-pressed={area === v} onClick={() => setArea(v)}>
                <span className="ico"><Icon /></span>
                <span><b>{l}</b><small>{money(monthPrice(car.specs, v))} {t('/month')}</small></span>
              </button>
            ))}
          </div>
        </>
      )}

      <h2 className={s.h}>{t('Where do you want the car?')}</h2>
      <div className="grid-2">
        <button type="button" className={`choice ${s.place}${!delivery ? ' on' : ''}`} aria-pressed={!delivery} onClick={() => setDraft({ delivery: false })}>
          <span className="ico"><Building2 /></span>
          <span><b>{t('At the office')}</b><small>{t('Free')}</small></span>
        </button>
        <button type="button" className={`choice ${s.place}${delivery ? ' on' : ''}`} aria-pressed={delivery} onClick={() => setDraft({ delivery: true })}>
          <span className="ico"><Truck /></span>
          <span><b>{t('Deliver to me')}</b><small>+{money(DELIVERY_FEE)}</small></span>
        </button>
      </div>
      {delivery && (
        <Field label={t('Delivery address')} id="addr">
          <input id="addr" className="input" placeholder={t('e.g. Ankawa, near the church')} value={draft.address || ''} onChange={(e) => setDraft({ address: e.target.value })} />
        </Field>
      )}
      <ErrorNote error={busy.error} />

      <BottomBar>
        <div className="price grow">
          <b>{money(rent)}</b>
          <small>{days ? t('{n} days', { n: days }) + ' · ' + car.model : t('Pick your dates')}</small>
        </div>
        <Button
          disabled={!ready || tooShort || (delivery && !(draft.address || '').trim())}
          onClick={() => { setArea(monthly ? area : undefined); nav(`/book/${carId}/extras`) }}
        >{t('Continue')}</Button>
      </BottomBar>
    </Screen>
  )
}
