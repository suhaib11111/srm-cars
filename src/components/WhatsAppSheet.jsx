// The office has two WhatsApp numbers: every WhatsApp button for customers opens this small list to pick one.
// Buttons call askWhatsApp(e) from lib/config.js. Mounted once in App.jsx.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import WhatsAppIcon from './WhatsAppIcon'
import { useI18n } from '../i18n/I18n'
import { OFFICE, waLink } from '../lib/config'
import s from './WhatsAppSheet.module.css'

export default function WhatsAppSheet() {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const from = useRef(null) // the button that opened it
  const close = () => setOpen(false)

  useEffect(() => {
    const onAsk = () => { from.current = document.activeElement; setOpen(true) }
    window.addEventListener('srm-whatsapp', onAsk)
    return () => window.removeEventListener('srm-whatsapp', onAsk)
  }, [])
  useEffect(() => {
    if (!open) return
    box.current?.focus({ preventScroll: true })
    const onKey = (e) => {
      if (e.key === 'Escape') close()
      if (e.key !== 'Tab') return
      const all = [...box.current.querySelectorAll('a, button')]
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
          <h2 id="wa-title">{t('Choose a WhatsApp number')}</h2>
          <button type="button" className={s.close} onClick={close} aria-label={t('Close')}><X aria-hidden="true" /></button>
        </header>
        {OFFICE.phones.map((p) => (
          <a key={p} className={s.number} href={waLink('', p)} target="_blank" rel="noreferrer" onClick={() => setTimeout(close)}>
            <span className={s.icon}><WhatsAppIcon /></span>
            <bdi dir="ltr">{p}</bdi>
          </a>
        ))}
      </section>
    </div>,
    document.body,
  )
}
