import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { Camera, Check, CircleAlert, Clock, CreditCard, IdCard, Lock, ShieldCheck, Trash2 } from 'lucide-react'
import { Button } from '../../components'
import CardCamera from '../../components/CardCamera'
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

/** Overall state of my photos: none | missing | pending | rejected | verified */
export function myDocsState(have = {}) {
  const list = Object.values(have)
  if (list.some((x) => x.status === 'rejected')) return 'rejected'
  if (ALL.every((k) => have[k]?.status === 'verified')) return 'verified'
  if (ALL.every((k) => have[k])) return 'pending'
  return list.length ? 'missing' : 'none'
}

/** The four photos, taken with the card camera. Used inside the booking and from Profile → My documents. */
export function DocumentBoxes({ onReady }) {
  const { t } = useI18n()
  const docs = useLoad(() => api.myDocuments(), [])
  const [have, setHave] = useState({})
  const [preview, setPreview] = useState({})
  const [cam, setCam] = useState(null) // the photos to take now
  const [error, setError] = useState(null)
  const [removing, setRemoving] = useState(null)

  useEffect(() => { if (docs.data) setHave(docs.data) }, [docs.data])
  useEffect(() => { onReady?.(ALL.every((k) => have[k])) }, [have, onReady])

  async function save(kind, blob) {
    await api.uploadDocument(blob, kind) // always "pending": the office checks it by eye
    setPreview((p) => ({ ...p, [kind]: URL.createObjectURL(blob) }))
    setHave((h) => ({ ...h, [kind]: { kind, status: 'pending', verified: false, reason: '', uploadedAt: new Date().toISOString() } }))
  }
  const open = (kinds) => {
    if (kinds.some((k) => have[k]?.status === 'verified') && !window.confirm(t('New photos must be checked again by the office. Continue?'))) return
    setError(null); setCam(kinds)
  }
  // a wrong photo (not one the office approved) can be taken back
  async function remove(kind) {
    if (!window.confirm(t('Remove this photo? You can take a new one any time.'))) return
    setRemoving(kind); setError(null)
    try {
      await api.removeDocument(kind)
      const without = (o) => { const n = { ...o }; delete n[kind]; return n }
      setHave(without); setPreview(without)
    } catch (x) { setError(x) } finally { setRemoving(null) }
  }

  if (docs.loading && !docs.data) return <Loading rows={2} height={160} />
  const state = myDocsState(have)
  const todo = ALL.filter((k) => !have[k] || have[k].status === 'rejected')
  const reason = Object.values(have).find((x) => x.status === 'rejected' && x.reason)?.reason
  const word = { verified: t('Verified'), pending: t('Pending check'), rejected: t('Rejected') }
  const head = {
    none: [t('Add your ID and licence'), t('4 photos: the front and back of your national ID and of your driving licence.')],
    missing: [t('{n} of 4 photos', { n: ALL.length - todo.length }), t('Take the missing photos so the office can check them.')],
    pending: [t('Pending check'), t('The office checks your photos by eye. You can still replace them.')],
    rejected: [t('Rejected'), reason ? t('Reason: {reason}', { reason }) : t('Some photos were not accepted. Take them again.')],
    verified: [t('Verified'), t('Your ID and licence are checked. You are ready to rent.')],
  }[state]

  return (
    <>
      <section className={`card ${s.docGroup}${state === 'rejected' ? ' danger-edge' : state === 'verified' ? ' lime-edge' : ''}`} aria-live="polite">
        <div className={s.docHead}>
          <span className="ico">{state === 'verified' ? <ShieldCheck /> : state === 'rejected' ? <CircleAlert /> : <Clock />}</span>
          <span className="grow"><b>{head[0]}</b><small>{head[1]}</small></span>
          {['pending', 'rejected', 'verified'].includes(state) && <span className={`status ${state === 'verified' ? 'status-confirmed' : state === 'rejected' ? 'status-cancelled' : 'status-pending'}`}>{word[state]}</span>}
        </div>
        {todo.length > 0
          ? <Button full icon={<Camera />} onClick={() => open(todo)}>{todo.length === 4 ? t('Take the 4 photos') : t('Take {n} photos', { n: todo.length })}</Button>
          : <Button full variant="glass" icon={<Camera />} onClick={() => open(ALL)}>{t('Replace all photos')}</Button>}
      </section>
      {GROUPS.map((g) => (
        <section key={g.title} className={`card ${s.docGroup}`}>
          <div className={s.docHead}>
            <span className="ico"><g.icon /></span>
            <span className="grow"><b>{t(g.title)}</b><small>{t(g.note)}</small></span>
          </div>
          <div className="grid-2">
            {g.kinds.map(([kind, side]) => {
              const x = have[kind]
              const pic = preview[kind] || x?.url
              return (
                <div key={kind} className={s.slot}>
                  <button type="button" className={`${s.box}${x?.status === 'verified' ? ' ' + s.done : ''}${x?.status === 'rejected' ? ' ' + s.bad : ''}`}
                    onClick={() => open([kind])} aria-label={t('{doc}, {side}', { doc: t(g.title), side: t(side) })}>
                    {pic && <img src={pic} alt="" />}
                    <span>
                      {x?.status === 'verified' ? <span className={s.tick}><Check /></span> : x?.status === 'rejected' ? <CircleAlert /> : x ? <Clock /> : <Camera />}
                      {x ? `${t(side)} · ${word[x.status]}` : t('Take {side}', { side: t(side).toLowerCase() })}
                    </span>
                  </button>
                  {x && x.status !== 'verified' && (
                    <button type="button" className={s.remove} disabled={removing === kind} onClick={() => remove(kind)}
                      aria-label={t('Remove {doc}, {side}', { doc: t(g.title), side: t(side) })}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      ))}
      <ErrorNote error={error} />
      <p className="notice plain"><Lock size={16} aria-hidden="true" style={{ flex: 'none' }} /><span className="grow">{t('Encrypted. Only the rental team can see them.')}</span></p>
      {cam && <CardCamera kinds={cam} onPhoto={save} onClose={() => { setCam(null); docs.reload() }} />}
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
