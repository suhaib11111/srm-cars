import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Button } from '../../components'
import { ErrorNote, Loading, Screen, StatusPill } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { bookingCode, rentalDays } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import s from './Booking.module.css'

export default function Sent() {
  const { id } = useParams()
  const { t, money, day, time } = useI18n()
  const b = useLoad(() => api.getBooking(id), [id])
  const { setDraft } = useApp()
  useEffect(() => { setDraft(null) }, [setDraft]) // booking is done: start fresh next time
  const x = b.data

  return (
    <Screen glow="top" className={s.sent}>
      <div className={s.rings}><span><Check aria-hidden="true" /></span></div>
      <h1 className="title-md">{t('Booking request sent!')}</h1>
      <p className="muted" style={{ lineHeight: 1.5, maxWidth: 300 }}>{t("The rental team will confirm within 30 minutes. We'll message you on WhatsApp.")}</p>

      {b.loading && !x ? <Loading rows={1} height={200} /> : x ? (
        <section className={`card ${s.ticket}`}>
          <div className={s.ticketHead}>
            <div><small>{t('BOOKING ID')}</small><b>{bookingCode(x.id)}</b></div>
            <StatusPill status={x.status} />
          </div>
          <dl className="kv" style={{ margin: 0 }}>
            <div><dt>{t('Car')}</dt><dd>{x.car?.name}</dd></div>
            <div><dt>{t('Dates')}</dt><dd>{day(x.startsAt)} → {day(x.endsAt)} · {t('{n} days', { n: rentalDays(x.startsAt, x.endsAt) })}</dd></div>
            <div><dt>{t('Pick-up')}</dt><dd>{x.delivery ? t('Delivery · {a}', { a: x.address }) : t('SRM CARS office')} · {time(x.startsAt)}</dd></div>
            <div><dt>{t('Pay at pick-up')}</dt><dd className="lime-text">{money(x.total)} + {t('{d} deposit', { d: money(x.deposit) })}</dd></div>
          </dl>
        </section>
      ) : <ErrorNote error={b.error} />}

      <div className="stack" style={{ width: '100%', marginTop: 'auto' }}>
        <Button full to="/bookings">{t('View my bookings')}</Button>
        <Button full variant="glass" to="/home">{t('Back to home')}</Button>
      </div>
    </Screen>
  )
}
