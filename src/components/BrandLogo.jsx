import { logoFor } from '../lib/brandLogos'

/**
 * A car brand's logo. Brands we have no logo for (Lexus, BYD…) show their name as lettering.
 *   brand: 'BMW', 'MERCEDES', 'RANGE ROVER'… (as splitName() gives it)
 *   color: true = the brand's own colour, false = current text colour
 */
export default function BrandLogo({ brand, color = false, size = 24, className = '' }) {
  const logo = logoFor(brand)
  if (!logo) {
    return (
      <span className={className} style={{ fontSize: size * 0.5, fontWeight: 800, letterSpacing: '0.12em', lineHeight: 1, whiteSpace: 'nowrap', direction: 'ltr' }}>
        {brand}
      </span>
    )
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={logo.d} fill={color ? logo.hex : 'currentColor'} />
    </svg>
  )
}
