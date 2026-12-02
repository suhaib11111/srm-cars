import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Baby, Check, Flower2, ShieldCheck, Tag, UserPlus, Gift } from 'lucide-react'
import { Button } from '../../components'
import { BottomBar, Loading, Screen, Toggle, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { isMonthly, loyalty, monthPrice, priceBooking, promoProblem } from '../../lib/pricing'
import { useLoad } from '../../state/App'
import { StepBar, useBooking } from './shared'
import s from './Booking.module.css'

const ICONS = { deco: Flower2, seat: Baby, driver: UserPlus, ins: ShieldCheck }

export default function Extras() {
  const { t, money } = useI18n()
  const nav = useNavigate()
  const { carId, car, loading, draft, setDraft, startsAt, days } = useBooking()
  const extras = useLoad(() => api.listExtras(), [])
  const mine = useLoad(() => api.myBookings(), [])
  const settings = useLoad(() => api.getSettings(), [])
  const [code, setCode] = useState(draft.promoCode || '')
  const [promo, setPromo] = useState(draft.promo || null)
  const [promoMsg, setPromoMsg] = useState('')
  const [checking, setChecking] = useState(false)

  if (!startsAt) return <Navigate to={`/book/${carId}/dates`} replace />
  if ((loading && !car) || !extras.data) return <Screen><TopBar title={t('Add extras')} /><Loading /></Screen>

  // Wedding decoration only makes sense for weddings
  const list = extras.data.filter((e) => e.id !== 'deco' || draft.occasion === 'Wedding')
  const chosen = (draft.extras || []).filter((id) => list.some((e) => e.id === id))
  const toggle = (id) => setDraft({ extras: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] })

  const loyal = loyalty(mine.data || [])
  const canFree = settings.data?.loyalty !== false && loyal.freeDays > 0
  const useFree = canFree && !!draft.freeDay
  const price = priceBooking({ pricePerDay: car.pricePerDay, days, extras: list, chosen, delivery: draft.delivery, promo, freeDay: useFree, specs: car.specs, area: draft.details?.area })
  const monthly = isMonthly(car.specs, days)
  const where = draft.details?.area === 'outside' ? t('Outside the city') : t('Inside the city')

  async function apply(e) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (!c) return
    setChecking(true); setPromoMsg('')
    try {
      const p = await api.findPromo(c)
      const firstRental = !(mine.data || []).some((b) => b.status === 'completed')
      const problem = promoProblem(p, { occasion: draft.occasion, days, firstRental })
      if (problem) {
        setPromo(null); setDraft({ promo: null, promoCode: null })
        setPromoMsg(t(problem, { occasion: t(p?.occasion || ''), n: p?.minDays }))
      } else {
        setPromo(p); setDraft({ promo: p, promoCode: p.code })
      }
    } finally { setChecking(false) }
  }

  const lines = [
    [monthly ? `${t('Monthly rental')} · ${where}` : t('Rent · {n} days × {p}', { n: days, p: money(car.pricePerDay) }), money(price.rent)],
    [t('Extras'), price.extrasTotal ? '+' + money(price.extrasTotal) : '—'],
  ]
  if (price.deliveryFee) lines.push([t('Delivery'), '+' + money(price.deliveryFee)])
  if (price.free) lines.push([t('Free day (loyalty)'), '−' + money(price.free), true])
  if (price.discount) lines.push([t('Promo {code}', { code: promo.code }), '−' + money(price.discount), true])

  return (
    <Screen bar glow="top">
      <TopBar title={t('Add extras')} back={`/book/${carId}/dates`} />
      <StepBar step={2} />
      <p className="muted small" style={{ marginTop: -8 }}>{car.name} · {t('{n} days', { n: days })} · {monthly ? <>{money(monthPrice(car.specs, draft.details?.area))} {t('/month')}</> : <>{money(car.pricePerDay)}{t('/day')}</>}</p>

      <div className="stack">
        {list.map((x) => {
          const Icon = ICONS[x.id] || Tag
          const on = chosen.includes(x.id)
          return (
            <button key={x.id} type="button" className={`choice${on ? ' on' : ''}`} aria-pressed={on} onClick={() => toggle(x.id)}>
              <span className="ico"><Icon /></span>
              <span className="grow"><b>{t(x.name)}</b><small>{t(x.note)}</small></span>
              <span style={{ textAlign: 'end' }}>
                <b className="lime-text">+{money(x.price)}</b>
                <small>{x.per === 'day' ? t('per day') : t('one time')}</small>
              </span>
              <span className={`check${on ? ' on' : ''}`} aria-hidden="true"><Check /></span>
            </button>
          )
        })}
      </div>

      <form className="card stack" onSubmit={apply}>
        <label htmlFor="promo" className={s.h}>{t('Promo code')}</label>
        <div className="row">
          <input id="promo" className="input grow" placeholder={t('e.g. WEDDING10')} value={code} dir="ltr"
            onChange={(e) => { setCode(e.target.value); setPromoMsg('') }} style={{ textTransform: 'uppercase' }} />
          <Button size="md" type="submit" loading={checking}>{t('Apply')}</Button>
        </div>
        {promo && <p className="small lime-text" role="status">✓ {promo.code} · {t(promo.title)}</p>}
        {promoMsg && <p className="small danger-text" role="alert">{promoMsg}</p>}
      </form>

      {canFree && (
        <div className="card between">
          <span className="row"><Gift className="lime-text" size={20} aria-hidden="true" /><span><b>{t('Use my free day')}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t('Loyalty reward · {n} ready', { n: loyal.freeDays })}</small></span></span>
          <Toggle label={t('Use my free day')} on={useFree} onChange={(v) => setDraft({ freeDay: v })} />
        </div>
      )}

      <section className="card kv">
        {lines.map(([k, v, good]) => (
          <div key={k}><span className="k">{k}</span><span className={`v${good ? ' lime-text' : ''}`}>{v}</span></div>
        ))}
        <hr className="divider" />
        <div><span className="k">{t('Total to pay at pick-up')}</span><span className="v" style={{ fontSize: 20 }}>{money(price.total)}</span></div>
        <div><span className="k faint small">{t('+ refundable deposit {d}', { d: money(price.deposit) })}</span></div>
      </section>

      <BottomBar>
        <div className="price grow"><b>{money(price.total)}</b><small>{t('{n} days', { n: days })} · {car.model}</small></div>
        <Button onClick={() => { setDraft({ extras: chosen, freeDay: useFree }); nav(`/book/${carId}/documents`) }}>{t('Continue')}</Button>
      </BottomBar>
    </Screen>
  )
}
