// The office has two WhatsApp numbers: every WhatsApp button for customers opens this small list to pick one.
// Buttons call askWhatsApp(text) from lib/config.js. Mounted once in App.jsx.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, LocateFixed, X } from 'lucide-react'
import WhatsAppIcon from './WhatsAppIcon'
import { useI18n } from '../i18n/I18n'
import { OFFICE, waLink } from '../lib/config'
import s from './WhatsAppSheet.module.css'

export default function WhatsAppSheet() {
  const { t } = useI18n()
  const [ask, setAsk] = useState(null) // { text, order }; null = closed
  const [extra, setExtra] = useState([]) // lines added by the order form
  const box = useRef(null)
  const from = useRef(null) // the button that opened it
  const open = !!ask
  const close = () => { setAsk(null); setExtra([]) }

  useEffect(() => {
    const onAsk = (e) => { from.current = document.activeElement; setExtra([]); setAsk(e.detail) }
    window.addEventListener('srm-whatsapp', onAsk)
    return () => window.removeEventListener('srm-whatsapp', onAsk)
  }, [])
  useEffect(() => {
    if (!open) return
    box.current?.focus({ preventScroll: true })
    const onKey = (e) => {
      if (e.key === 'Escape') close()
      if (e.key !== 'Tab') return
      const all = [...box.current.querySelectorAll('a, button, input, textarea')]
      const next = e.shiftKey ? all[0] : all[all.length - 1]
      if (document.activeElement === next) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); from.current?.focus?.({ preventScroll: true }) }
  }, [open])

  if (!open) return null
  return createPortal(
    <div className={s.layer} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <section ref={box} tabIndex={-1} className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="wa-title">
        <header>
          <h2 id="wa-title">{t(ask.order ? 'Book on WhatsApp' : 'Choose a WhatsApp number')}</h2>
          <button type="button" className={s.close} onClick={close} aria-label={t('Close')}><X aria-hidden="true" /></button>
        </header>
        {ask.order && <><OrderForm onChange={setExtra} /><p className={s.label}>{t('Choose a WhatsApp number')}</p></>}
        {[...OFFICE.phones, ...OFFICE.testWhatsApp].map((p) => (
          <a key={p} className={s.number} href={waLink([ask.text, ...extra].join('\n'), p)} target="_blank" rel="noreferrer" onClick={() => setTimeout(close)}>
            <span className={s.icon}><WhatsAppIcon /></span>
            <bdi dir="ltr">{p}</bdi>
          </a>
        ))}
      </section>
    </div>,
    document.body,
  )
}

/** Where they want the car, their location, and anything else → lines of the WhatsApp message. Nothing is saved. */
function OrderForm({ onChange }) {
  const { t } = useI18n()
  const [deliver, setDeliver] = useState(false)
  const [pin, setPin] = useState('') // Google Maps link
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    onChange([
      deliver ? `${t('Delivery')}: ${[address.trim(), pin].filter(Boolean).join(' ') || t('Deliver to me')}` : `${t('Pick-up')}: ${t('At the office')}`,
      note.trim(),
    ].filter(Boolean))
  }, [deliver, pin, address, note]) // eslint-disable-line react-hooks/exhaustive-deps

  function locate() {
    setErr(false)
    if (!navigator.geolocation) { setErr(true); return }
    setBusy(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setPin(`https://maps.google.com/?q=${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`); setBusy(false) },
      () => { setErr(true); setBusy(false) },
      { enableHighAccuracy: true, timeout: 12000 },
    )
  }

  return (
    <div className={s.form}>
      <p className={s.label} id="wa-where">{t('Where do you want the car?')}</p>
      <div className="seg" role="radiogroup" aria-labelledby="wa-where">
        {[[false, 'At the office'], [true, 'Deliver to me']].map(([v, l]) => (
          <button key={l} type="button" role="radio" aria-checked={deliver === v} className={`seg-btn${deliver === v ? ' on' : ''}`} onClick={() => setDeliver(v)}>{t(l)}</button>
        ))}
      </div>
      {deliver && (
        <>
          <button type="button" className={`${s.locate}${pin ? ' ' + s.located : ''}`} onClick={locate} disabled={busy} aria-busy={busy}>
            {pin ? <Check aria-hidden="true" /> : <LocateFixed aria-hidden="true" />}{pin ? t('Location added') : t('Send my location')}
          </button>
          {err && <p className={s.err} role="alert">{t('We could not get your location. Type the address, or send it in the chat.')}</p>}
          <input className="input" dir={address ? 'auto' : undefined} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('Or type the address')} aria-label={t('Or type the address')} autoComplete="street-address" />
        </>
      )}
      <label className={s.label} htmlFor="wa-note">{t('Anything else?')}</label>
      <textarea id="wa-note" className="input" dir={note ? 'auto' : undefined} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Dates, number of days, questions…')} />
    </div>
  )
}
