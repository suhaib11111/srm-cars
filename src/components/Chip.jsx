import { m } from 'motion/react'
import { SPRING } from '../lib/motion'
import styles from './Chip.module.css'

/**
 * Small pill you can turn on and off (brands, filters).
 *   selected: on/off
 *   tone:     colour when selected – 'white' (brand chips on Home) | 'lime'
 *   group:    chips that are one choice (only one on) share a name; the coloured pill then slides between them
 */
export default function Chip({ selected = false, tone = 'white', group, icon, className = '', children, ...rest }) {
  const cls = [styles.chip, selected && styles[tone], group && styles.grouped, className].filter(Boolean).join(' ')
  return (
    <button type="button" aria-pressed={selected} className={cls} {...rest}>
      {group && selected && <m.span layoutId={`chip-${group}`} className={`${styles.pill} ${styles['pill' + tone]}`} style={{ borderRadius: 999 }} transition={SPRING} aria-hidden="true" />}
      {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
      {children}
    </button>
  )
}
