import { Link } from 'react-router-dom'
import { ArrowUpRight, Clock, Heart } from 'lucide-react'
import CarSilhouette from './CarSilhouette'
import styles from './CarCard.module.css'

const formatPrice = (n, currency) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)

// "Mon 7 Dec, 10:00"
const formatBack = (date) =>
  new Date(date).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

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
  currency = 'USD',
  className = '',
}) {
  const sub = car.subtitle ?? [car.year, car.gearbox, car.seats && `${car.seats} seats`].filter(Boolean).join(' · ')
  const price = formatPrice(car.pricePerDay, currency)
  const photo = car.photo
    ? <img src={car.photo} alt="" loading="lazy" />
    : <CarSilhouette />
  const rented = rentedUntil && (
    <span className={styles.rented}>
      <Clock aria-hidden="true" />
      Rented · back {formatBack(rentedUntil)}
    </span>
  )
  const cover = to && (
    <Link to={to} className={styles.cover} aria-label={`${car.name}, ${price} per day`}>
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
          <p className={styles.rowPrice}><bdi><b>{price}</b><span>/day</span></bdi></p>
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
      <p className={styles.price}><bdi><b>{price}</b><span>/day</span></bdi></p>
      {cover}
      {onToggleSave && (
        <button
          type="button"
          className={`${styles.heart} ${saved ? styles.saved : ''}`}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${car.name} from saved` : `Save ${car.name}`}
          onClick={onToggleSave}
        >
          <Heart aria-hidden="true" />
        </button>
      )}
    </article>
  )
}
