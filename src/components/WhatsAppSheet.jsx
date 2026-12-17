// The office has two numbers. Every WhatsApp button and every Call office button for customers opens this small
// list to pick one. Buttons call askWhatsApp(e) or askCall(e) from lib/config.js. Mounted once in App.jsx.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import { Phone, X } from 'lucide-react'
import WhatsAppIcon from './WhatsAppIcon'
import { useI18n } from '../i18n/I18n'
import { OFFICE, telLink, waLink } from '../lib/config'
import useWide from '../lib/useWide'
import { backdrop, panel } from './sheetMotion'
import s from './WhatsAppSheet.module.css'

export default function WhatsAppSheet() {
  const { t } = useI18n()
  const [open, setOpen] = useState(null) // null | 'whatsapp' | 'call'
  const box = useRef(null)
  const from = useRef(null) // the button that opened it
  const close = () => setOpen(null)
  const wide = useWide()
  const last = useRef('whatsapp') // what the sheet showed, kept while it slides away
  if (open) last.current = open

  useEffect(() => {
    const ask = (mode) => () => { from.current = document.activeElement; setOpen(mode) }
    const wa = ask('whatsapp'), call = ask('call')
    window.addEventListener('srm-whatsapp', wa)
    window.addEventListener('srm-call', call)
    return () => { window.removeEventListener('srm-whatsapp', wa); window.removeEventListener('srm-call', call) }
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

  const call = last.current === 'call'
  return createPortal(
    <AnimatePresence>
      {open && (
    <m.div key="wa" className={s.layer} {...backdrop} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <m.section ref={box} tabIndex={-1} className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="wa-title" {...panel(wide, close)}>
        <span className={s.grip} aria-hidden="true" />
        <header>
          <h2 id="wa-title">{call ? t('Choose a number to call') : t('Choose a WhatsApp number')}</h2>
          <button type="button" className={s.close} onClick={close} aria-label={t('Close')}><X aria-hidden="true" /></button>
        </header>
        {OFFICE.phones.map((p) => (
          <a key={p} className={s.number} href={call ? telLink(p) : waLink('', p)} {...(call ? {} : { target: '_blank', rel: 'noreferrer' })} onClick={() => setTimeout(close)}>
            <span className={`${s.icon}${call ? ` ${s.callIcon}` : ''}`}>{call ? <Phone aria-hidden="true" /> : <WhatsAppIcon />}</span>
            <bdi dir="ltr">{p}</bdi>
          </a>
        ))}
      </m.section>
    </m.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
