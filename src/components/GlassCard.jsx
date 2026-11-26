import styles from './GlassCard.module.css'

/**
 * See-through card on black.
 *   radius:  'md' (20px) | 'lg' (30px)
 *   padding: number in px
 *   glow:    soft lime glow along the bottom
 *   as:      HTML tag to use ('section', 'article', 'li'…)
 */
export default function GlassCard({
  as: Tag = 'div',
  radius = 'lg',
  padding = 20,
  glow = false,
  className = '',
  style,
  children,
  ...rest
}) {
  const cls = [styles.card, styles[radius], className].filter(Boolean).join(' ')
  return (
    <Tag className={cls} style={{ padding, ...style }} {...rest}>
      {glow && <span className={styles.glow} aria-hidden="true" />}
      {children}
    </Tag>
  )
}
