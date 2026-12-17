import { lazy, Suspense, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, Check, ChevronRight, Clock, Fuel, Gauge, Heart, Rotate3d, Share2, ShieldCheck, Users, Zap, Cog } from 'lucide-react'
import { Button, IconButton } from '../../components'
import { BottomBar, CarImage, Empty, ErrorNote, Loading, Screen, Segmented, Stars, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { DEPOSIT, DEPOSIT_INSURED, priceOf } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import s from './CarDetails.module.css'
import { asset } from '../../lib/asset'
import { imgProps } from '../../lib/brands'
import { backFromCar, PHOTO_NAME } from '../../lib/motion'

const Spin360 = lazy(() => import('../../components/Spin360')) // downloads only when 360° is opened
import WhatsAppIcon from '../../components/WhatsAppIcon'
import { askWhatsApp } from '../../lib/config'

const ABOUT = {
  Sedan: 'Comfortable, fuel-saving sedan, great for city trips and airport pick-ups. Cleaned and checked before every rental.',
  SUV: 'Roomy SUV for families and mountain roads. Cleaned and checked before every rental.',
  Luxury: 'Premium car for weddings, business and special days. Washed and polished before every rental.',
  Van: 'Big van for groups, families and airport runs. Cleaned and checked before every rental.',
  Economy: 'Small, easy to park and very cheap on fuel. Cleaned and checked before every rental.',
}

export default function CarDetails() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, money, fmt } = useI18n()
  const { user, saved, toggleSaved } = useApp()
  const car = useLoad(() => api.getCar(id), [id], 60e3, 'car')
  // the card that was tapped passes its car along, so this page (and its photo) is there at once
  const passed = useLocation().state?.car
  const early = passed && String(passed.id) === String(id) ? passed : null
  const reviews = useLoad(() => api.carReviews(id), [id])
  const [tab, setTab] = useState('about')
  const [shot, setShot] = useState(0)
  const [spin, setSpin] = useState(false)
  const [copied, setCopied] = useState(false)

  if (car.loading && !car.data && !early) return <Screen><TopBar title={t('Car details')} /><Loading rows={3} height={160} /></Screen>
  if (!car.data && !early) return <Screen><TopBar title={t('Car details')} /><ErrorNote error={car.error || new Error('This car is not available.')} /></Screen>
  const c = car.data || early
  const photos = c.photos || []
  const frames = c.spin || []
  const isSaved = saved.includes(c.id)
  const sp = c.specs || {}
  const { amount, unit } = priceOf(c)

  async function share() {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: c.name, text: `${c.name} · ${money(amount)}${t(unit)}`, url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) }
    } catch { /* closed the share sheet */ }
  }

  const specs = [
    { icon: Fuel, l: c.fuel === 'Hybrid' ? t('Petrol + electric') : t('Fuel type'), v: t(c.fuel || 'Petrol') },
    { icon: Users, l: t('Seats'), v: t('{n} seats', { n: c.seats }) },
    sp.power && { icon: Zap, l: t('Power'), v: t('{n} hp', { n: sp.power }) },
    sp.topSpeed && { icon: Gauge, l: t('Top speed'), v: t('{n} km/h', { n: sp.topSpeed }) },
    { icon: Cog, l: t('Gearbox'), v: t(c.gearbox) },
    sp.engine ? { icon: Zap, l: t('Engine'), v: sp.engine } : { icon: CalendarDays, l: t('Model'), v: c.year || '—' },
  ].filter(Boolean)

  return (
    <Screen bar glow="none">
      <TopBar
        onBack={() => backFromCar(nav, c.id, () => (window.history.length > 1 ? nav(-1) : nav('/home')))}
        right={<>
          <IconButton label={copied ? t('Link copied') : t('Share')} icon={copied ? <Check /> : <Share2 />} onClick={share} />
          <IconButton label={isSaved ? t('Remove from saved') : t('Save car')} icon={<Heart fill={isSaved ? 'currentColor' : 'none'} />} active={isSaved} onClick={user ? () => toggleSaved(c.id) : () => nav('/login')} />
        </>}
      />

      <div className={s.title}>
        <p className={s.brand}>{c.brand}</p>
        <h1>{c.modelOnly || c.model}</h1>
        <p className={s.year}>{c.year}</p>
      </div>

      <div className={s.stage}>
        {photos.length ? (
          // the small photo (already loaded on the card) shows at once; the big one fades in over it
          <span className={s.photoWrap} style={shot === 0 ? { viewTransitionName: PHOTO_NAME } : undefined}>
            <img src={imgProps(photos[shot]).src} alt="" aria-hidden="true" draggable="false" className={s.mainPhoto} />
            <img key={photos[shot]} src={asset(photos[shot])} alt={c.name} draggable="false" className={s.mainPhoto} data-fade="" />
          </span>
        ) : <CarImage car={c} className={s.placeholder} />}
        {c.back && <span className={s.sticker} aria-hidden="true">{t('RENTED')}</span>}
      </div>

      <div className="between">
        {c.rating ? <span className="row small"><Stars value={c.rating} /><span className="faint">({t('{n} trips', { n: c.reviewsCount })})</span></span> : <span className={s.tag}>{t(c.type || 'Car')}</span>}
        {frames.length >= 3 && (
          <button type="button" className={s.spinBtn} onClick={() => setSpin(true)}><Rotate3d aria-hidden="true" />{t('360° View')}<ChevronRight className="flip-rtl" aria-hidden="true" /></button>
        )}
      </div>

      {photos.length > 1 && (
        <div className={s.thumbs}>
          {photos.slice(0, 4).map((p, i) => (
            <button key={p} type="button" className={`${s.thumb}${shot === i ? ' ' + s.thumbOn : ''}`} aria-label={t('Photo {n}', { n: i + 1 })} onClick={() => setShot(i)}>
              <img src={asset(p)} alt="" />
              {i === 3 && photos.length > 4 && <span className={s.more}>+{photos.length - 4}</span>}
            </button>
          ))}
        </div>
      )}
      {c.back && <p className={s.rented}><Clock aria-hidden="true" />{t('Rented now. You can book it for later dates.')}</p>}

      <div className={s.insured}>
        <span className={s.shield}><ShieldCheck aria-hidden="true" /></span>
        <span className="grow"><b>{t('Full insurance available')}</b><small>{t('Deposit drops from {a} to {b}', { a: money(DEPOSIT), b: money(DEPOSIT_INSURED) })}</small></span>
        <span className={s.insuredTag}><Check aria-hidden="true" />{t('Insured')}</span>
      </div>

      {(sp.monthIn || sp.monthOut) && (
        <section className={s.month} aria-label={t('Monthly rental')}>
          <h2><CalendarDays aria-hidden="true" />{t('Monthly rental')}<small>{t('30 days or more')}</small></h2>
          {sp.monthIn && <p><span>{t('Inside the city')}</span><bdi><b>{money(sp.monthIn)}</b> {t('/month')}</bdi></p>}
          {sp.monthOut && <p><span>{t('Outside the city')}</span><bdi><b>{money(sp.monthOut)}</b> {t('/month')}</bdi></p>}
        </section>
      )}

      <Segmented
        label={t('Car information')}
        value={tab}
        onChange={setTab}
        options={[{ value: 'about', label: t('Specifications') }, { value: 'gallery', label: t('Gallery') }, { value: 'reviews', label: t('Reviews') }]}
      />

      {tab === 'about' && (
        <>
          <div className={s.specs}>
            {specs.map(({ icon: Icon, v, l }) => (
              <div key={l}><span><Icon aria-hidden="true" /></span><small>{l}</small><b>{v}</b></div>
            ))}
          </div>
          <p className="muted" style={{ lineHeight: 1.55 }}>{t(ABOUT[c.type] || ABOUT.Sedan)}</p>
          <ul className={s.rules}>
            <li><Check aria-hidden="true" />{t('Minimum age 21')}</li>
            <li><Check aria-hidden="true" />{t('Valid driving licence + national ID')}</li>
            <li><Check aria-hidden="true" />{t('{d} deposit, returned at drop-off', { d: money(DEPOSIT) })}</li>
          </ul>
        </>
      )}

      {tab === 'gallery' && (photos.length
        ? <div className="grid-2">{photos.map((p) => <img key={p} src={asset(p)} alt="" className={s.galleryImg} loading="lazy" />)}</div>
        : <Empty title={t('Photos coming soon')} text={t('The office is adding real photos of this car.')} />)}

      {tab === 'reviews' && (
        reviews.loading ? <Loading rows={2} /> : reviews.data?.length ? (
          <div className="stack">
            {reviews.data.map((r) => (
              <article key={r.id} className="card">
                <div className="between"><b>{r.name}</b><Stars value={r.rating} /></div>
                {r.tags?.length > 0 && <p className="small lime-text" style={{ marginTop: 6 }}>{r.tags.map((x) => t(x)).join(' · ')}</p>}
                {r.comment && <p className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>{r.comment}</p>}
                {r.reply && <p className={s.reply}><b>SRM CARS:</b> {r.reply}</p>}
                <p className="tiny faint" style={{ marginTop: 8 }}>{fmt(r.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </article>
            ))}
          </div>
        ) : <Empty title={t('No reviews yet')} text={t('Reviews appear here after customers return the car. Each review is from a completed trip.')} />
      )}

      <BottomBar>
        <div className="price grow">
          <small>{t('Price')}</small>
          <b>{money(amount)}</b> <span>{t(unit)}</span>
        </div>
        <Button onClick={askWhatsApp} icon={<WhatsAppIcon />}>{t('Book on WhatsApp')}</Button>
      </BottomBar>

      {spin && <Suspense fallback={null}><Spin360 frames={frames} title={c.name} onClose={() => setSpin(false)} /></Suspense>}
    </Screen>
  )
}
