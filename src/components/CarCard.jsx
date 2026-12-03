import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays, Clock, Cog, Flame, Fuel, Heart, ShieldCheck, Users, Zap } from 'lucide-react'
import WhatsAppIcon from './WhatsAppIcon'
import CarSilhouette from './CarSilhouette'
import BrandLogo from './BrandLogo'
import { useI18n } from '../i18n/I18n'
import { imgProps, splitName } from '../lib/brands'
import { askWhatsApp, waLink } from '../lib/config'
import { priceOf } from '../lib/pricing'
import styles from './CarCard.module.css'

/**
 * A car in a list.
 *   car:     { name, brand?, modelOnly?, year, gearbox, seats, pricePerDay, photos?, rating? }
 *   variant: 'featured' (offer card: photo on top, specs, View details + WhatsApp) | 'row' (compact)
 *   to:      screen to open when tapped (Car details)
 *   saved / onToggleSave: the heart (featured and tile)
 *   rentedUntil: date the car comes back → "Rented · back Mon 7 Dec, 10:00"
 */
export default function CarCard({ car, variant = 'featured', to, saved = false, onToggleSave, rentedUntil, popular = false, className = '' }) {
  const { t, money, dayTime } = useI18n()
  const n = splitName(car.name)
  const brand = car.brand || n.brand
  const model = car.modelOnly || n.model
  const specs = car.subtitle ?? [car.year || n.year, car.gearbox && t(car.gearbox === 'Automatic' ? 'Auto' : car.gearbox), car.seats && t('{n} seats', { n: car.seats })].filter(Boolean).join(' · ')
  const { amount, unit } = priceOf(car) // by the month or by the day
  const price = money(amount)
  const src = car.photo || car.photos?.[0]
  const rented = rentedUntil && (
    <span className={styles.rented}>
      <Clock aria-hidden="true" />
      {t('Rented · back {time}', { time: dayTime(rentedUntil) })}
    </span>
  )
  const sticker = rentedUntil && <span className={styles.sticker} aria-hidden="true">{t('RENTED')}</span>
  const label = unit === '/month' ? `${car.name}, ${price} ${t('/month')}` : t('{car}, {price} per day', { car: car.name, price })

  const heart = onToggleSave && (
    <button
      type="button"
      className={`${styles.heart} ${saved ? styles.saved : ''}`}
      aria-pressed={saved}
      aria-label={saved ? t('Remove {car} from saved', { car: car.name }) : t('Save {car}', { car: car.name })}
      onClick={onToggleSave}
    >
      <Heart aria-hidden="true" />
    </button>
  )

  // Big card for the sideways list on Home: photo on top, name + price below
  if (variant === 'tile') {
    return (
      <article className={`${styles.tile}${rentedUntil ? ' ' + styles.isRented : ''} ${className}`}>
        <div className={styles.tilePhoto}>
          {src ? <img {...imgProps(src, '300px')} alt="" loading="lazy" /> : <CarSilhouette />}
          {sticker}
          {popular && <span className={styles.popular}><Flame aria-hidden="true" />{t('Popular')}</span>}
        </div>
        <div className={styles.tileBody}>
          <span className={styles.rowBrand}>{brand}</span>
          <h3 className={styles.tileName}>{model} <span>{car.year || n.year}</span></h3>
          {rented || <p className={styles.rowSub}>{specs}</p>}
          <div className={styles.tileFoot}>
            <p className={styles.rowPrice}><bdi><b>{price}</b><span>{t(unit)}</span></bdi></p>
          </div>
        </div>
        {to && <Link to={to} className={styles.cover} aria-label={label}><span className={`${styles.go} flip-rtl`} aria-hidden="true"><ArrowUpRight /></span></Link>}
        {heart}
      </article>
    )
  }

  if (variant === 'row') {
    return (
      <article className={`${styles.row}${rentedUntil ? ' ' + styles.isRented : ''} ${className}`}>
        <div className={styles.thumb}>{src ? <img {...imgProps(src, '120px')} alt="" loading="lazy" /> : <CarSilhouette />}{sticker}</div>
        <div className={styles.rowBody}>
          <span className={styles.rowBrand}>{brand}</span>
          <h3 className={styles.rowName}>{model}</h3>
          <p className={styles.rowSub}>{specs}</p>
          {rented}
          <p className={styles.rowPrice}><bdi><b>{price}</b><span>{t(unit)}</span></bdi></p>
        </div>
        {to && <Link to={to} className={styles.cover} aria-label={label} />}
      </article>
    )
  }

  // Offer card (Home): photo on top, name + price, four specs, View details + WhatsApp
  const full = n.full || car.name
  const power = car.specs?.power
  const hello = t('Hello SRM CARS, I would like to rent the {car}.', { car: full })
  const facts = [
    { icon: Users, v: t('{n} seats', { n: car.seats }) },
    { icon: Fuel, v: t(car.fuel || 'Petrol') },
    { icon: Cog, v: t(car.gearbox || 'Automatic') },
    power ? { icon: Zap, v: t('{n} hp', { n: power }) } : { icon: CalendarDays, v: car.year || n.year },
  ].filter((f) => f.v)
  return (
    <article className={`${styles.offer}${rentedUntil ? ' ' + styles.isRented : ''} ${className}`}>
      <div className={styles.photo} data-part="photo">
        {sticker}
        {src ? <img {...imgProps(src, '(max-width: 480px) 92vw, 440px')} alt="" loading="lazy" /> : <CarSilhouette />}
        {to && <Link to={to} className={styles.photoLink} tabIndex={-1} aria-hidden="true" />}
        {rentedUntil
          ? <span className={styles.badge}><Clock aria-hidden="true" />{t('Rented · back {time}', { time: dayTime(rentedUntil) })}</span>
          : car.type ? <span className={styles.badge} data-part="type"><ShieldCheck aria-hidden="true" />{t(car.type)}</span> : null}
        <span className={styles.logo}><BrandLogo brand={brand} color size={26} /></span>
        {heart}
      </div>
      <div className={styles.body}>
        <div className={styles.head}>
          <div className={styles.title} data-part="name">
            <h3>{full}</h3>
            <p>{[car.year || n.year, car.rating && `★ ${car.rating}`].filter(Boolean).join(' · ')}</p>
          </div>
          <p className={styles.price} data-part="price">
            <bdi><b>{price}</b></bdi><span>{t(unit)}</span>
          </p>
        </div>
        <ul className={styles.facts} data-part="facts">
          {facts.map(({ icon: Icon, v }, i) => <li key={i}><Icon aria-hidden="true" /><bdi>{v}</bdi></li>)}
        </ul>
        <div className={styles.actions}>
          {to && <Link to={to} className={styles.details} aria-label={label}>{t('View details')}<ArrowRight className="flip-rtl" aria-hidden="true" /></Link>}
          <a className={styles.wa} href={waLink(hello)} onClick={(e) => askWhatsApp(hello, e, true)} target="_blank" rel="noreferrer" aria-label={`${t('WhatsApp')}: ${full}`} title={t('WhatsApp')}>
            <WhatsAppIcon />
          </a>
        </div>
      </div>
    </article>
  )
}
