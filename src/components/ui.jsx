// Small shared pieces used by many screens.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, Globe, Minus, Plus, Star } from 'lucide-react'
import IconButton from './IconButton'
import CarSilhouette from './CarSilhouette'
import { LANGUAGES, useI18n } from '../i18n/I18n'
import { imgProps } from '../lib/brands'

/** Page wrapper. glow: 'top' | 'bottom' | 'none'. nav: leave room for the floating navbar. */
/** wide: a list screen that may use the full width on iPads and laptops (others stay a centred column) */
export function Screen({ glow = 'top', nav = false, bar = false, wide = false, className = '', children }) {
  return (
    <main className={`screen${nav ? ' screen-nav' : ''}${bar ? ' screen-bar' : ''}${wide ? ' screen-wide' : ''} ${className}`}>
      {glow !== 'none' && <span className={`screen-glow glow-${glow}`} aria-hidden="true" />}
      {children}
    </main>
  )
}

/** Back button + centred title + optional right-side action */
export function TopBar({ title, back, right, onBack }) {
  const nav = useNavigate()
  const { t } = useI18n()
  const goBack = onBack || (() => (back ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/home')))
  return (
    <header className="topbar">
      <IconButton label={t('Back')} icon={<ArrowLeft />} flip onClick={goBack} />
      {title && <h1 className="topbar-title">{title}</h1>}
      <div className="topbar-right">{right}</div>
    </header>
  )
}

export function SectionHead({ title, action }) {
  return (
    <div className="section-head">
      <h2>{title}</h2>
      {action}
    </div>
  )
}

/** Pill tabs: About / Gallery / Reviews, Upcoming / Active / Past */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={`seg-btn${value === o.value ? ' on' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.badge ? <span className="seg-badge">{o.badge}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ on, onChange, label, tone = 'lime' }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${tone}${on ? ' on' : ''}`} onClick={() => onChange(!on)}>
      <span />
    </button>
  )
}

export function Stepper({ value, onChange, min = 0, max = 99, label, format = (v) => v }) {
  const { t } = useI18n()
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={t('Less')} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}><Minus /></button>
      <b aria-live="polite">{format(value)}</b>
      <button type="button" aria-label={t('More')} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Plus /></button>
    </div>
  )
}

const STATUS = {
  pending: 'Pending', confirmed: 'Confirmed', active: 'Active', completed: 'Completed', cancelled: 'Cancelled',
  approved: 'Approved', declined: 'Declined', available: 'Available', rented: 'Rented', maintenance: 'In the garage',
}
export function StatusPill({ status }) {
  const { t } = useI18n()
  return <span className={`status status-${status}`}>{t(STATUS[status] || status)}</span>
}

export function Empty({ title, text, action }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function Loading({ rows = 3, height = 84 }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ height }} />)}
    </div>
  )
}

export function ErrorNote({ error, onRetry }) {
  const { t } = useI18n()
  if (!error) return null
  return (
    <div className="notice danger" role="alert">
      <span>{t(error.message || String(error))}</span>
      {onRetry && <button type="button" className="link" onClick={onRetry}>{t('Try again')}</button>}
    </div>
  )
}

/** Floating bar at the bottom of a screen (price + main button) */
export function BottomBar({ children }) {
  return <div className="bottom-bar">{children}</div>
}

export function Field({ label, hint, id, children }) {
  return (
    <label className="field" htmlFor={id}>
      <span className="field-label">{label}{hint && <small> {hint}</small>}</span>
      {children}
    </label>
  )
}

export function Stars({ value, size = 14 }) {
  return (
    <span className="stars" aria-label={`${value} / 5`}>
      <Star style={{ width: size, height: size }} fill="currentColor" aria-hidden="true" />
      <b>{value}</b>
    </span>
  )
}

export function CarImage({ car, className = '' }) {
  return (
    <div className={`car-img ${className}`}>
      {car?.photos?.[0] ? <img {...imgProps(car.photos[0], '160px')} alt="" loading="lazy" className="car-photo" /> : <CarSilhouette />}
    </div>
  )
}

/** Globe button with the language list. The list opens above the whole page and stays inside the screen,
 *  so no box around the button can cut it off. codes: only these languages (staff page). */
export function LanguageMenu({ codes }) {
  const { lang, setLang, t } = useI18n()
  const [at, setAt] = useState(null) // where the list opens: { top or bottom, left, dark }
  const ref = useRef(null)
  const list = useRef(null)
  const open = !!at
  const langs = codes ? LANGUAGES.filter((l) => codes.includes(l.code)) : LANGUAGES
  const close = () => { setAt(null); ref.current?.querySelector('button')?.focus() }

  function toggle() {
    if (open) return close()
    const r = ref.current.getBoundingClientRect()
    const w = 250, below = r.bottom + 10
    setAt({
      ...(below + langs.length * 62 + 60 <= window.innerHeight ? { top: below } : { bottom: 12 }), // 62 = the tallest row (Kurdish, Arabic)
      left: Math.min(Math.max(12, r.right - w), window.innerWidth - w - 12),
      dark: !!ref.current.closest('.dark-zone'),
    })
  }
  useEffect(() => {
    if (!open) return
    list.current?.querySelector('[aria-selected=true], button')?.focus({ preventScroll: true })
    const onKey = (e) => e.key === 'Escape' && close()
    const onResize = () => setAt(null)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => { document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize) }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="lang" ref={ref}>
      <IconButton
        label={t('Language')}
        icon={<Globe />}
        text={lang.toUpperCase()}
        active={open}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={toggle}
      />
      {open && createPortal(
        <div className={`lang-layer${at.dark ? ' dark-zone' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
          <div ref={list} className="lang-menu" role="listbox" aria-label={t('Language')} style={{ top: at.top, bottom: at.bottom, left: at.left }}>
            <div className="lang-head">{t('LANGUAGE')}</div>
            {langs.map((l) => (
              <button
                key={l.code}
                type="button"
                role="option"
                aria-selected={lang === l.code}
                className={`lang-row${lang === l.code ? ' on' : ''}`}
                onClick={() => { setLang(l.code); close() }}
              >
                <span className="lang-code">{l.code.toUpperCase()}</span>
                <span className="lang-names">
                  <b lang={l.code === 'ku' ? 'ckb' : l.code} className={l.dir === 'rtl' ? 'arabic' : ''}>{l.native}</b>
                  <small>{l.en}</small>
                </span>
                {lang === l.code && <Check className="lang-check" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
