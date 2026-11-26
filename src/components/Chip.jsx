import styles from './Chip.module.css'

/**
 * Small pill you can turn on and off (brands, filters).
 *   selected: on/off
 *   tone:     colour when selected – 'white' (brand chips on Home) | 'lime'
 */
export default function Chip({ selected = false, tone = 'white', icon, className = '', children, ...rest }) {
  const cls = [styles.chip, selected && styles[tone], className].filter(Boolean).join(' ')
  return (
    <button type="button" aria-pressed={selected} className={cls} {...rest}>
      {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
      {children}
    </button>
  )
}
