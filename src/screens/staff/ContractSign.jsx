// Hand-over: the company's contract, then the last page filled in automatically, "I have read and agree", the signature.
// A Word template (.docx) is filled in here too: every {blank} from the rental, and the ones the app can't know are typed
// by the staff; signing is blocked until none is empty. Signing makes ONE PDF (contract pages + signed last page),
// saves it under the contract's number (SRM-2026-0001), locked, then onSigned runs.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ExternalLink, FileWarning, PenLine, X } from 'lucide-react'
import { Button } from '../../components'
import { Field } from '../../components/ui'
import SignaturePad from '../../components/SignaturePad'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { BLANKS, blankLabel, fillBlanks } from '../../lib/contractBlanks'
import { canvasJpeg, drawContractPage } from '../../lib/contractPage'
import { bookingCode } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import s from './Contracts.module.css'

const ALL_KNOWN = BLANKS.map((x) => x.key)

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
  const [typed, setTyped] = useState({}) // blanks the app can't fill: what the staff typed
  const [b, setB] = useState(booking)
  const saved = useRef(null) // the contract, once saved: a retry then only finishes the hand-over
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const staffName = profile?.fullName || profile?.email || ''
  const template = tpl.data || null
  const word = !!template?.word

  const fill = (bk, c = null) => ({
    ...info, staffName, templateVersion: template?.version || null,
    ...(bk ? { code: bookingCode(bk.id), startsAt: bk.startsAt, endsAt: bk.endsAt, price: bk.total, deposit: bk.deposit } : {}),
    ...(c ? { contractNo: c.no, customerNo: c.customerNo } : {}),
  })
  // before signing the number isn't given yet: the preview shows where it goes
  const previewInfo = { contractNo: 'SRM-····', code: '#SRM-····', ...fill(b) }
  const ask = useMemo(() => (word ? fillBlanks(template.fields, previewInfo, {}).missing : []), [word, template, b, info]) // eslint-disable-line react-hooks/exhaustive-deps
  const left = ask.filter((tag) => !(typed[tag] || '').trim())

  useEffect(() => { if (template && !word) api.contractLink(template.path, { seconds: 3600 }).then(setTplUrl).catch(() => setTplUrl(null)) }, [template, word])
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
        const c = await api.prepareContract(bk.id) // the contract and its number
        const data = { ...fill(bk, c), signedAt: new Date().toISOString() }
        const known = fillBlanks(ALL_KNOWN, data, {}).values // every contract keeps its data, Word or not
        const blanks = word ? fillBlanks(template.fields, data, typed) : { values: {}, missing: [] }
        if (blanks.missing.length) throw new Error(t('Fill in: {list}', { list: blanks.missing.map((x) => t(blankLabel(x))).join(', ') }))
        const { buildContract } = await import('../../lib/contractPdf')
        let wordPages = null, templateBytes = null
        if (word) {
          const w = await import('../../lib/wordContract')
          const src = new Uint8Array(await (await api.contractFile(template.sourcePath)).arrayBuffer())
          wordPages = await w.wordPages(w.fillWord(src, blanks.values))
        } else if (template) templateBytes = await (await api.contractFile(template.path)).arrayBuffer()
        const page = await drawContractPage(data, sig)
        const bytes = await buildContract({ templateBytes, wordPages, pageJpeg: await canvasJpeg(page), title: `SRM CARS contract ${c.no}` })
        const signature = sig ? await (await fetch(sig)).blob() : null
        saved.current = await api.saveContract(c, bytes, { kind: 'signed', templateId: template?.id || null, fields: { ...known, ...blanks.values }, signature })
      }
      setBusy(t('Finishing…'))
      await onSigned?.(bk, saved.current)
    } catch (x) { setErr(t(x.message || 'Could not save. Try again.')) } finally { setBusy('') }
  }

  const blocked = !agree || !sig || left.length > 0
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
              <p className={s.faint}>v{template.version} · {template.title}{template.pages ? ' · ' + t('{n} pages', { n: template.pages }) : ''}{word ? ' · Word' : ''}</p>
              {word ? <WordView template={template} info={previewInfo} typed={typed} t={t} />
                : tplUrl && <>
                  <iframe className={s.pdf} src={tplUrl} title={t('Company contract')} />
                  <a className="link" href={tplUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} style={{ display: 'inline', verticalAlign: -2 }} /> {t('Open the full contract')}</a>
                </>}
            </>
          ) : (
            <p className={s.warn}><FileWarning aria-hidden="true" />{t('No company contract is uploaded yet, so only the last page below is signed. The manager or owner can add it in Contracts.')}</p>
          )}
        </section>

        {ask.length > 0 && (
          <section className={s.block} aria-labelledby="blanks-title">
            <h3 id="blanks-title"><PenLine size={16} style={{ display: 'inline', verticalAlign: -3 }} aria-hidden="true" /> {t('Fill in the blanks')}</h3>
            <p className={s.faint}>{t('The app doesn’t know these. The contract can’t be signed while one is empty.')}</p>
            <div className={s.blanks}>
              {ask.map((tag, i) => (
                <Field key={tag} label={t(blankLabel(tag))} id={`blank-${i}`}>
                  <input id={`blank-${i}`} className="input" value={typed[tag] || ''} aria-invalid={!(typed[tag] || '').trim()} required
                    onChange={(e) => setTyped((o) => ({ ...o, [tag]: e.target.value }))} />
                </Field>
              ))}
            </div>
          </section>
        )}

        <section className={s.block}>
          <h3>{ask.length ? 3 : 2} · {t('Last page (filled in for you)')}</h3>
          {preview ? <img className={s.page} src={preview} alt={t('Last page of the contract')} /> : <div className={`${s.page} skeleton`} />}
        </section>

        <section className={s.block}>
          <h3>{ask.length ? 4 : 3} · {t('Customer')}</h3>
          <button type="button" className={`choice${agree ? ' on' : ''}`} aria-pressed={agree} onClick={() => setAgree(!agree)}>
            <span className="grow"><b>{t('I have read and agree')}</b></span>
            <span className={`check${agree ? ' on' : ''}`}><Check /></span>
          </button>
          <SignaturePad onChange={setSig} label={t('Customer signature')} />
        </section>

        {err && <p className={s.err} role="alert">{err}</p>}
        <footer className={s.sheetFoot}>
          <Button full loading={!!busy} disabled={blocked} onClick={sign}>
            {busy || (left.length ? t('Fill in the blanks first') : !agree ? t('Tick “I have read and agree” first') : !sig ? t('The customer signs above') : action || t('Sign and save'))}
          </Button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}

/** The Word contract with the blanks filled in, as the customer will sign it (empty ones show their name in [brackets]) */
function WordView({ template, info, typed, t }) {
  const box = useRef(null)
  const src = useRef(null)
  const [state, setState] = useState('loading') // loading | ready | error
  const key = JSON.stringify([info, typed])
  useEffect(() => {
    let alive = true
    const id = setTimeout(async () => {
      try {
        const w = await import('../../lib/wordContract')
        if (!src.current) src.current = new Uint8Array(await (await api.contractFile(template.sourcePath)).arrayBuffer())
        const { values } = fillBlanks(template.fields, info, typed)
        const shown = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v || `[${t(blankLabel(k))}]`]))
        if (!alive || !box.current) return
        const pages = await w.showWord(w.fillWord(src.current, shown), box.current)
        const width = pages[0]?.offsetWidth || 800
        box.current.style.zoom = String(Math.min(1, (box.current.parentElement.clientWidth - 2) / width))
        setState('ready')
      } catch { if (alive) setState('error') }
    }, src.current ? 350 : 0)
    return () => { alive = false; clearTimeout(id) }
  }, [template.sourcePath, key]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={s.wordFrame} aria-busy={state === 'loading'}>
      {state === 'error' && <p className={s.warn}><FileWarning aria-hidden="true" />{t('Could not show the preview.')}</p>}
      {state === 'loading' && <div className={`${s.page} skeleton`} />}
      <div ref={box} className={s.word} aria-label={t('Company contract')} />
    </div>
  )
}
