import { useParams } from 'react-router-dom'
import { CarImage } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { priceOf, rentalDays } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'

export const TIMES = Array.from({ length: 29 }, (_, i) => {
  const m = 8 * 60 + i * 30
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`
})

/** "2026-12-04" + "10:00" → ISO date-time in the phone's time zone */
export const join = (date, time) => (date ? new Date(`${date}T${time || '10:00'}:00`).toISOString() : null)
export const ymd = (d) => {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

/** Everything the booking steps need: the car, the draft and the dates as real times */
export function useBooking() {
  const { carId } = useParams()
  const { draft, setDraft } = useApp()
  const car = useLoad(() => api.getCar(carId), [carId])
  const startsAt = join(draft.startDate, draft.pickupTime)
  const endsAt = join(draft.endDate, draft.returnTime)
  const days = startsAt && endsAt ? rentalDays(startsAt, endsAt) : 0
  return { carId: +carId, car: car.data, loading: car.loading, draft, setDraft, startsAt, endsAt, days }
}

export function StepBar({ step, of = 3 }) {
  const { t } = useI18n()
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="steps" aria-hidden="true">{Array.from({ length: of }, (_, i) => <span key={i} className={i < step ? 'on' : ''} />)}</div>
      <p className="eyebrow">{t('STEP {a} OF {b}', { a: step, b: of })}</p>
    </div>
  )
}

export function CarStrip({ car, right }) {
  const { t, money } = useI18n()
  if (!car) return null
  return (
    <div className="car-strip">
      <CarImage car={car} />
      <div className="grow">
        <b>{car.name}</b>
        <small>{t(car.gearbox)} · {t('{n} seats', { n: car.seats })}</small>
      </div>
      {right ?? <span className="price">{money(priceOf(car).amount)}<small className="faint" style={{ display: 'inline', fontSize: 12 }}> {t(priceOf(car).unit)}</small></span>}
    </div>
  )
}
