import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Check, CreditCard, IdCard, Lock, Upload } from 'lucide-react'
import { Button } from '../../components'
import { BottomBar, ErrorNote, Loading, Screen, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { useLoad } from '../../state/App'
import { StepBar, useBooking } from './shared'
import s from './Booking.module.css'

const GROUPS = [
  { title: 'National ID', note: 'Kurdistan or Iraqi ID card', icon: IdCard, kinds: [['id_front', 'Front side'], ['id_back', 'Back side']] },
  { title: 'Driving licence', note: 'Must be valid for the rental dates', icon: CreditCard, kinds: [['licence_front', 'Front side'], ['licence_back', 'Back side']] },
]
const ALL = ['id_front', 'id_back', 'licence_front', 'licence_back']

/** The four photo boxes. Used inside the booking and from Profile → My documents. */
export function DocumentBoxes({ onReady }) {
  const { t } = useI18n()
  const docs = useLoad(() => api.myDocuments(), [])
  const [have, setHave] = useState({})
  const [busy, setBusy] = useState({})
  const [preview, setPreview] = useState({})
  const [error, setError] = useState(null)

  useEffect(() => { if (docs.data) setHave(docs.data) }, [docs.data])
  useEffect(() => { onReady?.(ALL.every((k) => have[k])) }, [have, onReady])

  async function upload(kind, file) {
    if (!file) return
    if (!file.type.startsWith('image/')) { setError(new Error('Please choose a photo.')); return }
    setError(null)
    setPreview((p) => ({ ...p, [kind]: URL.createObjectURL(file) }))
    setBusy((b) => ({ ...b, [kind]: true }))
    try {
      await api.uploadDocument(file, kind)
      setHave((h) => ({ ...h, [kind]: { verified: false, uploadedAt: new Date().toISOString() } }))
    } catch (err) { setError(err) } finally { setBusy((b) => ({ ...b, [kind]: false })) }
  }

  if (docs.loading && !docs.data) return <Loading rows={2} height={160} />
  return (
    <>
      {GROUPS.map((g) => (
        <section key={g.title} className={`card ${s.docGroup}`}>
          <div className={s.docHead}>
            <span className="ico"><g.icon /></span>
            <span className="grow"><b>{t(g.title)}</b><small>{t(g.note)}</small></span>
            {g.kinds.every(([k]) => have[k]?.verified) && <span className="status status-confirmed">{t('Verified')}</span>}
          </div>
          <div className="grid-2">
            {g.kinds.map(([kind, side]) => {
              const done = !!have[kind]
              return (
                <label key={kind} className={`${s.box}${done ? ' ' + s.done : ''}`}>
                  {preview[kind] && <img src={preview[kind]} alt="" />}
                  <span>
                    {busy[kind] ? <span className="skeleton" style={{ width: 30, height: 30, borderRadius: 15 }} />
                      : done ? <span className={s.tick}><Check /></span> : <Upload />}
                    {done ? t('{side} · Uploaded', { side: t(side) }) : t('Upload {side}', { side: t(side).toLowerCase() })}
                  </span>
                  <input type="file" accept="image/*" aria-label={t('{doc}, {side}', { doc: t(g.title), side: t(side) })} onChange={(e) => upload(kind, e.target.files?.[0])} />
                </label>
              )
            })}
          </div>
        </section>
      ))}
      <ErrorNote error={error} />
      <p className="notice plain"><Lock size={16} aria-hidden="true" style={{ flex: 'none' }} /><span className="grow">{t('Encrypted. Only the rental team can see them.')}</span></p>
    </>
  )
}

/** Booking step 3 – documents, then send the request */
export default function Documents() {
  const { t } = useI18n()
  const nav = useNavigate()
  const { carId, car, draft, startsAt, endsAt } = useBooking()
  const [ready, setReady] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  if (!startsAt) return <Navigate to={`/book/${carId}/dates`} replace />

  async function send() {
    setSending(true); setError(null)
    try {
      const b = await api.createBooking({
        carId, startsAt, endsAt, occasion: draft.occasion, delivery: !!draft.delivery, address: draft.address,
        extras: draft.extras || [], promoCode: draft.promoCode || null, freeDay: !!draft.freeDay, details: draft.details || {},
      })
      nav(`/booking-sent/${b.id}`, { replace: true }) // the Sent screen clears the draft
    } catch (err) { setError(err) } finally { setSending(false) }
  }

  return (
    <Screen bar glow="bottom">
      <TopBar title={t('Your documents')} back={`/book/${carId}/extras`} />
      <StepBar step={3} />
      <div>
        <h1 className="title-md">{t('Verify your identity')}</h1>
        <p className="muted small" style={{ marginTop: 6 }}>{t('A one-time step. Photos must be clear and readable.')}</p>
      </div>
      <DocumentBoxes onReady={setReady} />
      <ErrorNote error={error} />
      <BottomBar>
        <div className="price grow"><b>{car ? car.model : ''}</b><small>{t('Pay at pick-up')}</small></div>
        <Button loading={sending} disabled={!ready} onClick={send}>{t('Send request')}</Button>
      </BottomBar>
    </Screen>
  )
}

/** Profile → My documents */
export function MyDocuments() {
  const { t } = useI18n()
  return (
    <Screen glow="top">
      <TopBar title={t('My documents')} back="/profile" />
      <p className="muted small">{t('Upload once. We use them for every booking.')}</p>
      <DocumentBoxes />
    </Screen>
  )
}
