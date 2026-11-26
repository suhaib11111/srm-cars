import { Link } from 'react-router-dom'
import styles from './Button.module.css'

/**
 * Pill button.
 *   variant: 'primary' (lime, the main action) | 'dark' | 'glass'
 *   size:    'lg' (56px) | 'md' (46px)
 *   icon / iconEnd: a lucide icon. With variant="dark", iconEnd sits in a white circle (GET STARTED).
 *   to: turns it into a link to another screen.
 */
export default function Button({
  variant = 'primary',
  size = 'lg',
  full = false,
  icon,
  iconEnd,
  loading = false,
  disabled = false,
  to,
  type = 'button',
  className = '',
  children,
  ...rest
}) {
  const endCircle = variant === 'dark' && iconEnd
  const cls = [
    styles.btn,
    styles[variant],
    styles[size],
    full && styles.full,
    endCircle && styles.withEnd,
    className,
  ].filter(Boolean).join(' ')

  const content = (
    <>
      {loading ? (
        <span className={styles.spinner} aria-hidden="true" />
      ) : (
        icon && <span className={styles.icon} aria-hidden="true">{icon}</span>
      )}
      <span className={styles.label}>{children}</span>
      {iconEnd && (
        <span className={`${endCircle ? styles.endCircle : styles.icon} flip-rtl`} aria-hidden="true">
          {iconEnd}
        </span>
      )}
    </>
  )

  if (to && !disabled) {
    return <Link to={to} className={cls} {...rest}>{content}</Link>
  }
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  )
}
