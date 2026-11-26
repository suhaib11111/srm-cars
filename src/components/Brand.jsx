import styles from './Brand.module.css'

export const BRAND_NAME = 'SRM CARS'

/** Logo placeholder until the real logo is ready: a lime dot + SRM CARS. */
export function BrandMark({ className = '' }) {
  return (
    <span className={`${styles.mark} ${className}`}>
      <span className={styles.dot} aria-hidden="true" />
      {BRAND_NAME}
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
