import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, Flame, Heart, Star } from 'lucide-react'
import CarSilhouette from './CarSilhouette'
import { useI18n } from '../i18n/I18n'
import { imgProps, splitName } from '../lib/brands'
import styles from './CarCard.module.css'

/**
 * A car in a list.
 *   car:     { name, brand?, modelOnly?, year, gearbox, seats, pricePerDay, photos?, rating? }
 *   variant: 'featured' (offer card: big price + brand on the left, photo on the right) | 'row' (compact)
 *   to:      screen to open when tapped (Car details)
 *   saved / onToggleSave: the heart (featured only)
 *   rentedUntil: date the car comes back → "Rented · back Mon 7 Dec, 10:00"
 */
export default function CarCard({ car, variant = 'featured', to, saved = false, onToggleSave, rentedUntil, popular = false, className = '' }) {
  const { t, money, dayTime } = useI18n()
  const n = splitName(car.name)
  const brand = car.brand || n.brand
  const model = car.modelOnly || n.model
  const specs = car.subtitle ?? [car.year || n.year, car.gearbox && t(car.gearbox === 'Automatic' ? 'Auto' : car.gearbox), car.seats && t('{n} seats', { n: car.seats })].filter(Boolean).join(' · ')
  const price = money(car.pricePerDay)
  const src = car.photo || car.photos?.[0]
  const rented = rentedUntil && (
    <span className={styles.rented}>
      <Clock aria-hidden="true" />
      {t('Rented · back {time}', { time: dayTime(rentedUntil) })}
    </span>
  )
  const label = t('{car}, {price} per day', { car: car.name, price })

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
      <article className={`${styles.tile} ${className}`}>
        <div className={styles.tilePhoto}>
          {src ? <img {...imgProps(src, '300px')} alt="" loading="lazy" /> : <CarSilhouette />}
          {popular && <span className={styles.popular}><Flame aria-hidden="true" />{t('Popular')}</span>}
        </div>
        <div className={styles.tileBody}>
          <span className={styles.rowBrand}>{brand}</span>
          <h3 className={styles.tileName}>{model} <span>{car.year || n.year}</span></h3>
          {rented || <p className={styles.rowSub}>{specs}</p>}
          <div className={styles.tileFoot}>
            <p className={styles.rowPrice}><bdi><b>{price}</b><span>{t('/day')}</span></bdi></p>
          </div>
        </div>
        {to && <Link to={to} className={styles.cover} aria-label={label}><span className={`${styles.go} flip-rtl`} aria-hidden="true"><ArrowUpRight /></span></Link>}
        {heart}
      </article>
    )
  }

  if (variant === 'row') {
    return (
      <article className={`${styles.row} ${className}`}>
        <div className={styles.thumb}>{src ? <img {...imgProps(src, '120px')} alt="" loading="lazy" /> : <CarSilhouette />}</div>
        <div className={styles.rowBody}>
          <span className={styles.rowBrand}>{brand}</span>
          <h3 className={styles.rowName}>{model}</h3>
          <p className={styles.rowSub}>{specs}</p>
          {rented}
          <p className={styles.rowPrice}><bdi><b>{price}</b><span>{t('/day')}</span></bdi></p>
        </div>
        {to && <Link to={to} className={styles.cover} aria-label={label} />}
      </article>
    )
  }

  return (
    <article className={`${styles.offer} ${className}`}>
      <div className={styles.photo}>
        {src ? <img {...imgProps(src)} alt="" loading="lazy" /> : <CarSilhouette />}
      </div>
      <div className={styles.text}>
        <p className={styles.price}><bdi><b>{price}</b><span>{t('/day')}</span></bdi></p>
        <h3 className={styles.brand}>{brand}</h3>
        <p className={styles.model}>{model}</p>
        <p className={styles.specs}>{specs}</p>
        {rented || (car.rating ? <span className={styles.rating}><Star aria-hidden="true" />{car.rating}</span> : null)}
      </div>
      {to && (
        <Link to={to} className={styles.cover} aria-label={label}>
          <span className={`${styles.go} flip-rtl`} aria-hidden="true"><ArrowUpRight /></span>
        </Link>
      )}
      {onToggleSave && (
        <button
          type="button"
          className={`${styles.heart} ${saved ? styles.saved : ''}`}
          aria-pressed={saved}
          aria-label={saved ? t('Remove {car} from saved', { car: car.name }) : t('Save {car}', { car: car.name })}
          onClick={onToggleSave}
        >
          <Heart aria-hidden="true" />
        </button>
      )}
    </article>
  )
}
