// Hand-over: the company's contract, then the last page filled in automatically, "I have read and agree", the signature.
// Signing makes ONE PDF (contract pages + signed last page), saves it locked under contracts/<booking_id>/, then onSigned runs.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ExternalLink, FileWarning, X } from 'lucide-react'
import { Button } from '../../components'
import SignaturePad from '../../components/SignaturePad'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { canvasJpeg, drawContractPage } from '../../lib/contractPage'
import { bookingCode } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import s from './Contracts.module.css'

/**
 * info:     what goes on the last page (customerName, customerPhone, car, plate, startsAt, endsAt, price, deposit, addons, fuelOut, kmOut)
 * booking:  the booking, when it already exists (app bookings, signing again)
 * prepare:  async () => booking, when the rental is made only now (New rental). It must be safe to call twice.
 * onSigned: async (booking, contract) after the PDF is saved. onClose(booking | null).
 */
export default function ContractSign({ info, booking = null, prepare, onSigned, onClose, action }) {
  const { t } = useI18n()
  const { profile } = useApp()
  const tpl = useLoad(() => api.activeContract(), [])
  const [tplUrl, setTplUrl] = useState(null)
  const [preview, setPreview] = useState(null)
  const [agree, setAgree] = useState(false)
  const [sig, setSig] = useState(null)
  const [b, setB] = useState(booking)
  const saved = useRef(null) // the contract, once saved: a retry then only finishes the hand-over
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const staffName = profile?.fullName || profile?.email || ''
  const template = tpl.data || null

  const fill = (bk) => ({
    ...info, staffName, templateVersion: template?.version || null,
    ...(bk ? { code: bookingCode(bk.id), startsAt: bk.startsAt, endsAt: bk.endsAt, price: bk.total, deposit: bk.deposit } : {}),
  })

  useEffect(() => { if (template) api.contractLink(template.path, { seconds: 3600 }).then(setTplUrl).catch(() => setTplUrl(null)) }, [template])
  useEffect(() => {
    let alive = true
    drawContractPage(fill(b)).then((c) => alive && setPreview(c.toDataURL('image/jpeg', 0.82)))
    return () => { alive = false }
  }, [template, b]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape' && !busy) onClose(b) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [busy, b, onClose])

  async function sign() {
    setErr('')
    try {
      let bk = b
      if (!bk) { setBusy(t('Renting out the car…')); bk = await prepare(); setB(bk) }
      if (!saved.current) {
        setBusy(t('Saving the contract…'))
        const [{ buildContract }, templateBytes] = await Promise.all([
          import('../../lib/contractPdf'),
          template ? api.contractFile(template.path).then((x) => x.arrayBuffer()) : null,
        ])
        const page = await drawContractPage({ ...fill(bk), signedAt: new Date().toISOString() }, sig)
        const bytes = await buildContract({ templateBytes, pageJpeg: await canvasJpeg(page), title: `SRM CARS contract ${bookingCode(bk.id)}` })
        saved.current = await api.saveContract(bk.id, bytes, { kind: 'signed', templateVersion: template?.version || null })
      }
      setBusy(t('Finishing…'))
      await onSigned?.(bk, saved.current)
    } catch (x) { setErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy('') }
  }

  return createPortal(
    <div className={s.sheetWrap} role="dialog" aria-modal="true" aria-labelledby="sign-title">
      <div className={s.sheet}>
        <header className={s.sheetHead}>
          <h2 id="sign-title">{t('Contract and signature')}</h2>
          <button type="button" className={s.close} onClick={() => onClose(b)} disabled={!!busy} aria-label={t('Close')}><X aria-hidden="true" /></button>
        </header>

        <section className={s.block}>
          <h3>1 · {t('Company contract')}</h3>
          {tpl.loading && !tpl.data ? <p className={s.faint}>{t('Loading…')}</p> : template ? (
            <>
              <p className={s.faint}>v{template.version} · {template.title}{template.pages ? ' · ' + t('{n} pages', { n: template.pages }) : ''}</p>
              {tplUrl && <iframe className={s.pdf} src={tplUrl} title={t('Company contract')} />}
              {tplUrl && <a className="link" href={tplUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} style={{ display: 'inline', verticalAlign: -2 }} /> {t('Open the full contract')}</a>}
            </>
          ) : (
            <p className={s.warn}><FileWarning aria-hidden="true" />{t('No company contract is uploaded yet, so only the last page below is signed. The manager or owner can add it in Contracts.')}</p>
          )}
        </section>

        <section className={s.block}>
          <h3>2 · {t('Last page (filled in for you)')}</h3>
          {preview ? <img className={s.page} src={preview} alt={t('Last page of the contract')} /> : <div className={`${s.page} skeleton`} />}
        </section>

        <section className={s.block}>
          <h3>3 · {t('Customer')}</h3>
          <button type="button" className={`choice${agree ? ' on' : ''}`} aria-pressed={agree} onClick={() => setAgree(!agree)}>
            <span className="grow"><b>{t('I have read and agree')}</b></span>
            <span className={`check${agree ? ' on' : ''}`}><Check /></span>
          </button>
          <SignaturePad onChange={setSig} label={t('Customer signature')} />
        </section>

        {err && <p className={s.err} role="alert">{err}</p>}
        <footer className={s.sheetFoot}>
          <Button full loading={!!busy} disabled={!agree || !sig} onClick={sign}>
            {busy || (!agree ? t('Tick “I have read and agree” first') : !sig ? t('The customer signs above') : action || t('Sign and save'))}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
