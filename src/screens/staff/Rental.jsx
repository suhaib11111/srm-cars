// One rental on the staff page: who, which car, dates, the ID photos and the contract
// (View / Download / Share, sign again = a new contract, or add a scanned paper contract as a backup).
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { FilePlus2, FileSignature, Phone } from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import ContractFiles from '../../components/ContractFiles'
import { Button } from '../../components'
import { ErrorNote, Loading, StatusPill } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { telLink, waLink } from '../../lib/config'
import { bookingCode } from '../../lib/pricing'
import { useLoad } from '../../state/App'
import ContractSign from './ContractSign'
import { contractInfo, DocsCheck } from './Staff'
import { DocGrid } from './Verifications'
import d from './Desk.module.css'
import s from './Contracts.module.css'

export default function Rental() {
  const { id } = useParams()
  const { t, money, dayTime } = useI18n()
  const q = useLoad(() => api.getBooking(id), [id])
  const desk = useLoad(() => api.bookingDocs(id), [id])
  const [n, setN] = useState(0)
  const [signing, setSigning] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const b = q.data

  async function scan(e) {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    setBusy(true); setErr('')
    try {
      const { filesToPdf } = await import('../../lib/contractPdf')
      const { bytes } = await filesToPdf(files)
      await api.saveContract(await api.prepareContract(b.id), bytes, { kind: 'scan' })
      setN((x) => x + 1)
    } catch (x) { setErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy(false) }
  }

  if (q.loading && !b) return <div className={d.page}><Loading rows={3} /></div>
  if (!b) return <div className={d.page}><ErrorNote error={q.error || new Error('Booking not found.')} /></div>
  return (
    <div className={d.page}>
      <header className={d.top}>
        <div>
          <h1>{bookingCode(b.id)} · {b.car?.model || b.car?.name}</h1>
          <p className={d.when}>{b.customer?.name} · {b.hasApp ? t('Has the app') : t('Walk-in')}</p>
        </div>
        <StatusPill status={b.status} />
      </header>

      <section className={d.card}>
        <div className={s.summary}>
          <div><small>{t('Customer')}</small><b>{b.customer?.name || '—'}</b></div>
          <div><small>{t('Phone')}</small><b dir="ltr">{b.customer?.phone || '—'}</b></div>
          <div><small>{t('Car')}</small><b>{b.car?.model || b.car?.name}</b></div>
          <div><small>{t('Plate')}</small><b dir="ltr">{b.car?.plate || '—'}</b></div>
          <div><small>{t('Pick-up')}</small><b>{dayTime(b.startsAt)}</b></div>
          <div><small>{t('Return')}</small><b>{dayTime(b.endsAt)}</b></div>
          <div><small>{t('Price')}</small><b>{money(b.total)}</b></div>
          <div><small>{t('Deposit')}</small><b>{money(b.deposit)}</b></div>
          {(b.fuelOut || b.kmOut) && <div><small>{t('Fuel / km out')}</small><b>{[b.fuelOut && t(b.fuelOut), b.kmOut && `${b.kmOut} km`].filter(Boolean).join(' · ')}</b></div>}
        </div>
        {b.customer?.phone && (
          <div className={d.row} style={{ marginTop: 14 }}>
            <Button size="md" variant="glass" icon={<Phone />} onClick={() => (window.location.href = telLink(b.customer.phone))}>{t('Call')}</Button>
            <Button size="md" variant="glass" icon={<WhatsAppIcon green />} onClick={() => window.open(waLink('', b.customer.phone), '_blank', 'noopener')}>{t('WhatsApp')}</Button>
          </div>
        )}
      </section>

      <section className={d.card} aria-labelledby="ct">
        <h2 id="ct" className={d.h2}>{t('Contract')}</h2>
        <ContractFiles bookingId={b.id} phone={b.customer?.phone} refresh={n} emptyText={t('No contract saved for this rental yet.')} />
        <div className={d.row} style={{ marginTop: 14 }}>
          <Button size="md" variant="glass" icon={<FileSignature />} onClick={() => setSigning(true)}>{t('Sign again (new version)')}</Button>
          <label className={s.fileBtn} aria-busy={busy}>
            <FilePlus2 aria-hidden="true" />{busy ? t('Saving…') : t('Add a scanned paper contract')}
            <input type="file" accept="application/pdf,image/*" multiple onChange={scan} disabled={busy} />
          </label>
        </div>
        <p className={s.faint} style={{ marginTop: 10 }}>{t('Signed contracts are locked. Signing again or adding a scan makes a new contract with a new number; the old one stays, marked voided.')}</p>
        {err && <p className={s.err} role="alert">{err}</p>}
      </section>

      <section className={d.card} aria-labelledby="ids">
        <h2 id="ids" className={d.h2}>{t('ID and licence')}</h2>
        {b.customerId && <DocsCheck customerId={b.customerId} startOpen />}
        {(desk.data || []).length > 0 && <>
          <p className={s.faint} style={{ margin: '12px 0 8px' }}>{t('Photographed at the desk')}</p>
          <DocGrid docs={desk.data} wide />
        </>}
        {!b.customerId && !(desk.data || []).length && <p className={s.faint}>{t('No photos for this rental.')}</p>}
      </section>

      {signing && (
        <ContractSign booking={b} info={contractInfo(b, { fuelOut: b.fuelOut ? t(b.fuelOut) : '' })}
          onSigned={async () => { setSigning(false); setN((x) => x + 1) }} onClose={() => setSigning(false)} />
      )}
    </div>
  )
}
