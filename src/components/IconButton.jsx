import { Link } from 'react-router-dom'
import styles from './IconButton.module.css'

/**
 * Round button with one icon (back, heart, globe, filters…).
 *   label:   what it does, read by screen readers (required)
 *   variant: 'glass' | 'lime' | 'dark'
 *   size:    'sm' (40) | 'md' (46) | 'lg' (56)
 *   active:  turns lime (e.g. the globe while the language menu is open)
 *   text:    small text after the icon, makes it a pill (e.g. "EN")
 *   flip:    mirror the icon in right-to-left languages (arrows)
 */
export default function IconButton({
  label,
  icon,
  text,
  variant = 'glass',
  size = 'md',
  active = false,
  flip = false,
  to,
  className = '',
  ...rest
}) {
  const cls = [
    styles.btn,
    styles[active ? 'lime' : variant],
    styles[size],
    text && styles.withText,
    className,
  ].filter(Boolean).join(' ')

  const content = (
    <>
      <span className={`${styles.icon}${flip ? ' flip-rtl' : ''}`} aria-hidden="true">{icon}</span>
      {text && <span className={styles.text}>{text}</span>}
    </>
  )

  if (to) {
    return <Link to={to} aria-label={label} className={cls} {...rest}>{content}</Link>
  }
  return (
    <button type="button" aria-label={label} className={cls} {...rest}>
      {content}
    </button>
  )
}
