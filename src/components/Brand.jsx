import { asset } from '../lib/asset'
import styles from './Brand.module.css'

export const BRAND_NAME = 'SRM CARS'

/**
 * The SRM logo (chrome letters + blue ring, cut out of its dark background: public/brand/logo.webp).
 *   height: logo height in px
 *   chip:   put it on a small navy tile – for light backgrounds, where the chrome letters would fade
 */
export function BrandMark({ height = 44, chip = false, className = '' }) {
  return (
    <span className={`${styles.mark}${chip ? ' ' + styles.chip : ''} ${className}`}>
      <img src={asset('/brand/logo.webp')} alt={BRAND_NAME} height={height} style={{ height }} draggable="false" />
    </span>
  )
}

/** Soft blurred lime circle for behind cars and the bottom of screens. Position it with `style`. */
export function Glow({ size = 320, strength = 0.5, className = '', style }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.glow} ${className}`}
      style={{ width: size, height: size, '--strength': strength, ...style }}
    />
  )
}
