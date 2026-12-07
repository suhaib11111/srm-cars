// The signed contract of a booking: View / Download / Share. Used on the customer's booking page and on the staff rental page.
// Share: the phone's share sheet with the PDF (Web Share API); where that can't send files → WhatsApp with a link valid 7 days.
import { useEffect, useRef, useState } from 'react'
import { Download, Eye, FileSignature, Share2 } from 'lucide-react'
import Button from './Button'
import api from '../data/api'
import { useI18n } from '../i18n/I18n'
import { waLink } from '../lib/config'
import { bookingCode } from '../lib/pricing'
import { useLoad } from '../state/App'

export const contractName = (bookingId, version) => `SRM-CARS-${bookingCode(bookingId).replace('#', '')}-v${version}.pdf`
const nameOf = (c, bookingId) => c.fileName || contractName(bookingId, c.version) // the name the office gave it (Contracts page)

/** phone: who to send it to on WhatsApp (staff side); empty → WhatsApp asks who. refresh: change it to load again. */
export default function ContractFiles({ bookingId, phone = '', refresh = 0, emptyText = null }) {
  const { t, dayTime } = useI18n()
  const list = useLoad(() => api.bookingContracts(bookingId), [bookingId, refresh])
  const ready = useRef({}) // the newest PDF, fetched ahead so Share opens straight away (phones need the tap to be "fresh")
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const all = list.data || []
  const latest = all[0]

  useEffect(() => {
    if (!latest || ready.current[latest.path]) return
    api.contractFile(latest.path).then((b) => { ready.current[latest.path] = new File([b], nameOf(latest, bookingId), { type: 'application/pdf' }) }).catch(() => {})
  }, [latest, bookingId])

  async function view(c) {
    setErr('')
    const w = window.open('', '_blank') // opened during the tap, so it isn't blocked
    try { const url = await api.contractLink(c.path); if (w) w.location.href = url; else window.location.href = url } catch (x) { w?.close(); setErr(t(x.message)) }
  }
  async function download(c) {
    setErr(''); setBusy('dl' + c.id)
    try {
      const name = nameOf(c, bookingId)
      const a = document.createElement('a')
      a.href = await api.contractLink(c.path, { download: name }); a.download = name; a.rel = 'noopener'
      document.body.appendChild(a); a.click(); a.remove()
    } catch (x) { setErr(t(x.message)) } finally { setBusy('') }
  }
  async function share(c) {
    setErr(''); setBusy('sh' + c.id)
    try {
      let file = ready.current[c.path]
      if (!file) file = new File([await api.contractFile(c.path)], nameOf(c, bookingId), { type: 'application/pdf' })
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: t('SRM CARS rental contract') }); return } catch (x) { if (x.name === 'AbortError') return }
      }
      const link = await api.contractLink(c.path, { seconds: 7 * 86400 })
      const text = t('Your SRM CARS rental contract ({code}): {link}', { code: bookingCode(bookingId), link })
      window.open(phone ? waLink(text, phone) : `https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    } catch (x) { setErr(t(x.message)) } finally { setBusy('') }
  }

  if (list.loading && !list.data) return null
  if (!latest) return emptyText ? <p className="small faint">{emptyText}</p> : null
  const label = (c) => (c.kind === 'scan' ? t('Paper contract (scan)') : t('Signed contract'))
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="ico" style={{ flex: 'none' }}><FileSignature /></span>
        <span className="grow">
          <b>{label(latest)} · {latest.no || `v${latest.version}`}</b>
          <small className="faint" style={{ display: 'block', fontSize: 12 }}>
            {t('Signed {time}', { time: dayTime(latest.signedAt) })}{latest.staffName ? ' · ' + t('by {name}', { name: latest.staffName }) : ''}
          </small>
        </span>
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <Button size="md" variant="glass" icon={<Eye />} onClick={() => view(latest)}>{t('View')}</Button>
        <Button size="md" variant="glass" icon={<Download />} loading={busy === 'dl' + latest.id} onClick={() => download(latest)}>{t('Download')}</Button>
        <Button size="md" icon={<Share2 />} loading={busy === 'sh' + latest.id} onClick={() => share(latest)}>{t('Share')}</Button>
      </div>
      {all.length > 1 && (
        <details>
          <summary className="small faint" style={{ cursor: 'pointer' }}>{t('Older versions ({n})', { n: all.length - 1 })}</summary>
          <ul className="stack" style={{ gap: 6, marginTop: 8, listStyle: 'none', padding: 0 }}>
            {all.slice(1).map((c) => (
              <li key={c.id} className="between small">
                <span>{label(c)} · {c.no || `v${c.version}`} · {dayTime(c.signedAt)}</span>
                <button type="button" className="link" onClick={() => view(c)}>{t('View')}</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {err && <p className="small danger-text" role="alert">{err}</p>}
    </div>
  )
}
