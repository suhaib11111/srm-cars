import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, Heart } from 'lucide-react'
import CarSilhouette from './CarSilhouette'
import { useI18n } from '../i18n/I18n'
import styles from './CarCard.module.css'

/**
 * A car in a list.
 *   car:     { name, year, gearbox, seats, pricePerDay, photo?, subtitle? }
 *   variant: 'featured' (big card on Home) | 'row' (compact, for search results)
 *   to:      screen to open when tapped (Car details)
 *   saved / onToggleSave: the heart (featured only)
 *   rentedUntil: date the car comes back → shows "Rented · back Mon 7 Dec, 10:00"
 */
export default function CarCard({
  car,
  variant = 'featured',
  to,
  saved = false,
  onToggleSave,
  rentedUntil,
  className = '',
}) {
  const { t, money, dayTime } = useI18n()
  const sub = car.subtitle ?? [car.year, car.gearbox && t(car.gearbox), car.seats && t('{n} seats', { n: car.seats })].filter(Boolean).join(' · ')
  const price = money(car.pricePerDay)
  const src = car.photo || car.photos?.[0]
  const photo = src
    ? <img src={src} alt="" loading="lazy" />
    : <CarSilhouette />
  const rented = rentedUntil && (
    <span className={styles.rented}>
      <Clock aria-hidden="true" />
      {t('Rented · back {time}', { time: dayTime(rentedUntil) })}
    </span>
  )
  const cover = to && (
    <Link to={to} className={styles.cover} aria-label={t('{car}, {price} per day', { car: car.name, price })}>
      {variant === 'featured' && (
        <span className={`${styles.go} flip-rtl`} aria-hidden="true"><ArrowUpRight /></span>
      )}
    </Link>
  )

  if (variant === 'row') {
    return (
      <article className={`${styles.row} ${className}`}>
        <div className={styles.thumb}>{photo}</div>
        <div className={styles.rowBody}>
          <h3 className={styles.rowName}>{car.name}</h3>
          <p className={styles.sub}>{sub}</p>
          {rented}
          <p className={styles.rowPrice}><bdi><b>{price}</b><span>{t('/day')}</span></bdi></p>
        </div>
        {cover}
      </article>
    )
  }

  return (
    <article className={`${styles.featured} ${className}`}>
      <div className={styles.head}>
        <h3 className={styles.name}>{car.name}</h3>
        <p className={styles.sub}>{sub}</p>
        {rented}
      </div>
      <div className={styles.photo}>{photo}</div>
      <p className={styles.price}><bdi><b>{price}</b><span>{t('/day')}</span></bdi></p>
      {cover}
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
