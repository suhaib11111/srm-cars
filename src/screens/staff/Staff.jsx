import { useEffect, useMemo, useState } from 'react'
import PullToRefresh from '../../components/PullToRefresh'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Camera, Check, FileText, Phone } from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import CardCamera from '../../components/CardCamera'
import { Button } from '../../components'
import { Empty, ErrorNote, Field, Loading, Screen, Segmented, Toggle, TopBar } from '../../components/ui'
import api from '../../data/api'
import { translateIn, useI18n } from '../../i18n/I18n'
import { telLink, waLink } from '../../lib/config'
import { bookingCode, LATE_FEE } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import { DOC_KINDS } from '../../lib/cardPhoto'
import { placeLabel } from '../account/Bookings'
import ContractFiles from '../../components/ContractFiles'
import ContractSign from './ContractSign'
import { DOC_LABEL, DocBadge, DocGrid, docsState, ReviewActions } from './Verifications'
import s from './Staff.module.css'
import c from './Contracts.module.css'

const EXTRA_NAMES = { deco: 'Wedding decoration', seat: 'Child seat', driver: 'Extra driver', ins: 'Full insurance' }

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const FUEL = ['¼', '½', '¾', 'Full']

/** App bookings to hand over or take back on a day (late returns show up today) */
export function buildJobs(bookings, date, isToday) {
  const out = []
  for (const b of bookings) {
    if (b.walkin) continue // walk-in rentals are handled on the desk's Cars and Returns tabs
    // pick-ups: confirmed cars leaving that day (and the ones already handed over that day)
    if (b.status === 'confirmed' && sameDay(b.startsAt, date)) out.push({ b, kind: 'pickup', at: b.startsAt })
    if (b.status !== 'cancelled' && b.handedOverAt && sameDay(b.handedOverAt, date)) out.push({ b, kind: 'pickup', at: b.startsAt, doneAt: b.handedOverAt })
    // returns: cars due back that day, late ones (shown today) and the ones already back
    const late = isToday && b.status === 'active' && new Date(b.endsAt) < new Date(new Date().setHours(0, 0, 0, 0))
    if (b.status === 'active' && (sameDay(b.endsAt, date) || late)) out.push({ b, kind: 'return', at: b.endsAt, late: late || new Date(b.endsAt) < new Date() })
    if (b.returnedAt && sameDay(b.returnedAt, date)) out.push({ b, kind: 'return', at: b.endsAt, doneAt: b.returnedAt })
  }
  return out.sort((a, z) => new Date(a.at) - new Date(z.at))
}

/* ───────── Today's jobs ───────── */
export function StaffToday() {
  const { t, time, day } = useI18n()
  const { profile, setProfile } = useApp()
  const list = useLoad(() => api.allBookings(), [])
  const [when, setWhen] = useState('today')
  const [tab, setTab] = useState('all')
  const date = useMemo(() => { const d = new Date(); if (when === 'tomorrow') d.setDate(d.getDate() + 1); return d }, [when])

  const jobs = useMemo(() => buildJobs(list.data || [], date, when === 'today'), [list.data, date, when])

  const shown = jobs.filter((j) => tab === 'all' || j.kind === tab)
  const left = (k) => jobs.filter((j) => j.kind === k && !j.doneAt).length
  const hour = new Date().getHours()
  const first = profile?.fullName?.split(' ')[0] || ''
  const hello = hour < 12 ? t('Morning, {name}', { name: first }) : hour < 18 ? t('Afternoon, {name}', { name: first }) : t('Evening, {name}', { name: first })

  async function shift(on) { setProfile(await api.updateProfile({ onShift: on })) }

  return (
    <Screen glow="top">
      <PullToRefresh onRefresh={list.reload} busy={list.loading} />
      <header className="between">
        <div>
          <p className="eyebrow">{t('STAFF · SRM CARS OFFICE')}</p>
          <h1 className="title-md" style={{ marginTop: 4 }}>{hello}</h1>
        </div>
        <Link to="/profile" className={s.avatar} aria-label={t('Profile')}>{(profile?.fullName || '?')[0]}</Link>
      </header>
      <div className="card between">
        <span><b>{profile?.onShift ? t('On shift') : t('Off shift')}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t('The office sees who is working now')}</small></span>
        <Toggle label={t('On shift')} on={!!profile?.onShift} onChange={shift} />
      </div>
      <div className="tiles">
        <div className="tile"><b>{left('pickup')}</b><small>{t('Pick-ups left')}</small></div>
        <div className="tile"><b>{left('return')}</b><small>{t('Returns left')}</small></div>
        <div className="tile"><b>{jobs.filter((j) => j.doneAt).length}</b><small>{t('Done')}</small></div>
      </div>
      <Segmented label={t('Day')} value={when} onChange={setWhen} options={[{ value: 'today', label: t('Today') }, { value: 'tomorrow', label: t('Tomorrow') }]} />
      <div className="row">
        {[['all', 'All'], ['pickup', 'Pick-ups'], ['return', 'Returns']].map(([v, l]) => (
          <button key={v} type="button" aria-pressed={tab === v} className={`seg-btn${tab === v ? ' on' : ''}`} style={{ flex: 'none', padding: '0 16px', border: '1px solid var(--glass-border)' }} onClick={() => setTab(v)}>{t(l)}</button>
        ))}
      </div>
      <ErrorNote error={list.error} onRetry={list.reload} />
      {list.loading && !list.data ? <Loading rows={3} height={150} /> : shown.length ? (
        <div className="stack">
          {shown.map(({ b, kind, at, doneAt, late }) => (
            <article key={b.id + kind} className={`card ${s.job}${doneAt ? ' ' + s.done : ''}${late && !doneAt ? ' danger-edge' : ''}`}>
              <div className="between">
                <span className="row"><b className={s.time}>{time(at)}</b><span className={`${s.kind} ${kind === 'pickup' ? s.pick : ''}`}>{kind === 'pickup' ? t('PICK-UP') : t('RETURN')}</span>{late && !doneAt && <span className="status status-cancelled">{t('Late')}</span>}</span>
                {b.customer?.phone && <a className={s.call} href={telLink(b.customer.phone)} aria-label={t('Call {name}', { name: b.customer.name })}><Phone /></a>}
              </div>
              <div>
                <b className={s.car}>{b.car?.name}</b> <span className={s.plate}>{b.car?.plate}</span>
                <p className="small muted" style={{ marginTop: 4 }}>{b.customer?.name}{b.occasion && b.occasion !== 'Self-drive' ? ' · ' + t(b.occasion) : ''} · {placeLabel(b, t)}</p>
                {kind === 'return' && !doneAt && <p className="tiny faint">{t('Due {time}', { time: day(b.endsAt) + ' ' + time(b.endsAt) })}</p>}
              </div>
              {doneAt
                ? <p className="small lime-text">✓ {t('Done at {time}', { time: time(doneAt) })}</p>
                : <Button full size="md" to={kind === 'pickup' ? `/staff/handover/${b.id}` : `/staff/return/${b.id}`}>{kind === 'pickup' ? t('Start handover') : t('Check returned car')}</Button>}
            </article>
          ))}
        </div>
      ) : <Empty title={when === 'today' ? t('No jobs left today') : t('No jobs tomorrow yet')} text={t('Confirmed bookings show up here on their day.')} />}
    </Screen>
  )
}

/** A customer's ID + licence photos: status, the photos, Approve / Reject. onState(state) tells the page (the hand-over lock). */
export function DocsCheck({ customerId, startOpen = false, wide = false, onState, refresh = 0 }) {
  const { t } = useI18n()
  const docs = useLoad(() => api.customerDocs(customerId), [customerId, refresh])
  const [open, setOpen] = useState(startOpen)
  const all = docs.data || []
  const state = docsState(all)
  useEffect(() => { if (docs.data) onState?.(state) }, [docs.data, state]) // eslint-disable-line react-hooks/exhaustive-deps
  const why = all.find((d) => d.status === 'rejected' && d.reason)
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row small" style={{ alignItems: 'center' }}>
        <DocBadge state={state} count={all.length} />
        <span className="grow" />
        {all.length > 0 && <button type="button" className="link" onClick={() => setOpen((o) => !o)}><FileText size={14} style={{ display: 'inline', verticalAlign: -2 }} /> {open ? t('Hide photos') : t('See photos')}</button>}
      </div>
      {why && <p className="small danger-text">{t('Rejected: {reason}', { reason: why.reason })}</p>}
      {open && all.length > 0 && <DocGrid docs={all} wide={wide} />}
      {open && <ReviewActions customerId={customerId} docs={all} onDone={docs.reload} />}
    </div>
  )
}

/** Staff photograph the four real cards at the desk (walk-ins, or app customers who never uploaded) */
export function DeskPhotos({ photos, setPhotos }) {
  const { t } = useI18n()
  const [cam, setCam] = useState(null)
  const urls = useMemo(() => Object.fromEntries(Object.entries(photos).map(([k, b]) => [k, URL.createObjectURL(b)])), [photos])
  useEffect(() => () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u)), [urls])
  const have = DOC_KINDS.filter((k) => photos[k]).length
  return (
    <div className="stack" style={{ gap: 8 }}>
      {have > 0 && (
        <div className={c.thumbs}>
          {DOC_KINDS.map((k) => (photos[k]
            ? <button key={k} type="button" onClick={() => setCam([k])} aria-label={t('Retake {doc}', { doc: t(DOC_LABEL[k]) })} style={{ padding: 0 }}><img src={urls[k]} alt="" /></button>
            : <span key={k}>{t(DOC_LABEL[k])}</span>))}
        </div>
      )}
      <Button size="md" variant={have === 4 ? 'glass' : 'primary'} icon={<Camera />} onClick={() => setCam(have === 4 ? DOC_KINDS : DOC_KINDS.filter((k) => !photos[k]))}>
        {have === 4 ? t('Take the photos again') : have ? t('Take the other {n} photos', { n: 4 - have }) : t('Photograph the cards here')}
      </Button>
      {cam && <CardCamera kinds={cam} onPhoto={async (k, blob) => setPhotos((p) => ({ ...p, [k]: blob }))} onClose={() => setCam(null)} />}
    </div>
  )
}

/** Hand-over is locked until the photos are verified (or taken at the desk now) AND staff tick that the real card matches */
export function CardMatch({ on, onChange, disabled }) {
  const { t } = useI18n()
  return (
    <button type="button" className={`choice${on ? ' on' : ''}`} aria-pressed={on} disabled={disabled} onClick={() => onChange(!on)} style={disabled ? { opacity: 0.55 } : undefined}>
      <span className="grow"><b>{t('I checked the real card matches the photos')}</b>
        {disabled && <small className="faint" style={{ display: 'block', fontSize: 12 }}>{t('First the ID and licence photos must be verified.')}</small>}</span>
      <span className={`check${on ? ' on' : ''}`}><Check /></span>
    </button>
  )
}

/** What the last page of the contract shows, from a booking */
export function contractInfo(b, extra = {}) {
  return {
    code: bookingCode(b.id), customerName: b.customer?.name || '', customerPhone: b.customer?.phone || '',
    car: b.car?.model || b.car?.name || '', plate: b.car?.plate || '', startsAt: b.startsAt, endsAt: b.endsAt,
    price: b.total, deposit: b.deposit, addons: (b.extras || []).map((x) => EXTRA_NAMES[x] || x).join(', '), fuelOut: b.fuelOut || '', kmOut: b.kmOut || '', ...extra,
  }
}

function Check6({ n, title, sub, done, onToggle, children }) {
  return (
    <section className={`card ${s.step}${done ? ' lime-edge' : ''}`}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="grow"><b>{n} · {title}</b>{sub && <small className="muted" style={{ display: 'block', fontSize: 12, marginTop: 2 }}>{sub}</small>}</span>
        {onToggle && <button type="button" className={`check${done ? ' on' : ''}`} aria-pressed={done} aria-label={title} onClick={onToggle}><Check /></button>}
      </div>
      {children}
    </section>
  )
}

/* ───────── Hand over car ───────── */
export function Handover() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, money, time } = useI18n()
  const q = useLoad(() => api.getBooking(id), [id])
  const b = q.data
  const [car, setCar] = useState(false)
  const [ids, setIds] = useState(false)
  const [photos, setPhotos] = useState([false, false, false, false])
  const [fuel, setFuel] = useState(null)
  const [km, setKm] = useState('')
  const [sides, setSides] = useState([false, false, false, false])
  const [noDamage, setNoDamage] = useState(false)
  const [paid, setPaid] = useState(false)
  const [docState, setDocState] = useState('none')
  const [desk, setDesk] = useState({}) // photos of the real cards taken here, when the app photos are not verified
  const [signing, setSigning] = useState(false)
  const [signed, setSigned] = useState(0)

  if (q.loading && !b) return <Screen><TopBar title={t('Hand over car')} /><Loading /></Screen>
  if (!b) return <Screen><TopBar title={t('Hand over car')} back="/staff" /><ErrorNote error={q.error || new Error('Booking not found.')} /></Screen>

  const SIDES = ['Front', 'Rear', 'Left side', 'Right side']
  const damageMarked = sides.some(Boolean)
  const docsOk = docState === 'verified' || DOC_KINDS.every((k) => desk[k])
  const checks = [car, ids && docsOk, photos.every(Boolean), !!fuel && /^\d+$/.test(km.replace(/\s/g, '')), damageMarked || noDamage, paid]
  const doneCount = checks.filter(Boolean).length
  const finished = b.status === 'active' || b.status === 'completed'
  const tr = translateIn(b.customer?.lang || 'ku') // the customer's language
  const msg = tr.t('Hello {name}, your {car} is handed over. Return by {time}. Have a good trip! – SRM CARS', { name: b.customer?.name?.split(' ')[0] || '', car: b.car?.model, time: tr.dayTime(b.endsAt) })

  const kmOut = +km.replace(/\s/g, '')
  // after the customer signed: the desk photos (if any) go on their account as verified, then the car is handed over
  async function finish() {
    if (docState !== 'verified' && DOC_KINDS.every((k) => desk[k])) await api.deskSaveDocs({ customerId: b.customerId, photos: desk })
    await api.handOver(b.id, { fuelOut: fuel, kmOut, damageNotes: damageMarked ? t('Existing damage: {s}', { s: SIDES.filter((_, i) => sides[i]).map((x) => t(x)).join(', ') }) : '' })
    setSigning(false); setSigned((n) => n + 1); q.reload()
  }

  return (
    <Screen glow="top">
      <TopBar title={t('Hand over car')} back="/staff" />
      <p className="muted small" style={{ marginTop: -8 }}>{bookingCode(b.id)} · {b.customer?.name} · {time(b.startsAt)}</p>
      <div className="between"><b>{t('Checklist')}</b><span className="lime-text small" style={{ fontWeight: 700 }}>{t('{a} / {b} done', { a: finished ? 6 : doneCount, b: 6 })}</span></div>

      <Check6 n={1} title={t('Car')} sub={`${b.car?.name} · ${b.car?.plate || ''}`} done={car} onToggle={() => setCar(!car)} />
      <Check6 n={2} title={t('ID and licence')} done={ids && docsOk}>
        <DocsCheck customerId={b.customerId} onState={setDocState} />
        {docState !== 'verified' && !finished && (
          <div className={c.gate}>
            <p className="small">{t('Not verified yet. Check them in Verifications, or photograph the real cards here.')}</p>
            <DeskPhotos photos={desk} setPhotos={setDesk} />
          </div>
        )}
        {!finished && <CardMatch on={ids && docsOk} disabled={!docsOk} onChange={setIds} />}
      </Check6>
      <Check6 n={3} title={t('Photos of the car')} sub={t('Take them with your phone, then tick each side')} done={photos.every(Boolean)}>
        <div className={s.four}>
          {['Front', 'Rear', 'Left', 'Right'].map((l, i) => (
            <button key={l} type="button" aria-pressed={photos[i]} className={`seg-btn${photos[i] ? ' on' : ''}`} onClick={() => setPhotos(photos.map((v, k) => (k === i ? !v : v)))}>{t(l)}</button>
          ))}
        </div>
      </Check6>
      <Check6 n={4} title={t('Fuel and mileage')} done={checks[3]}>
        <div className={s.four} role="radiogroup" aria-label={t('Fuel level')}>
          {FUEL.map((f) => <button key={f} type="button" role="radio" aria-checked={fuel === f} className={`seg-btn${fuel === f ? ' on' : ''}`} onClick={() => setFuel(f)}>{t(f)}</button>)}
        </div>
        <Field label={t('Mileage (km)')} id="km"><input id="km" className="input" inputMode="numeric" placeholder={t('e.g. 24310')} value={km} onChange={(e) => setKm(e.target.value)} dir="ltr" /></Field>
      </Check6>
      <Check6 n={5} title={t('Mark existing scratches')} sub={t('Tap a side to mark damage. Leave clear if none.')} done={checks[4]}>
        <div className="grid-2">
          {SIDES.map((l, i) => (
            <button key={l} type="button" aria-pressed={sides[i]} className={`seg-btn${sides[i] ? ' on' : ''}`} style={{ border: '1px solid var(--glass-border)' }} onClick={() => { setSides(sides.map((v, k) => (k === i ? !v : v))); setNoDamage(false) }}>
              {sides[i] ? t('{s} · damage', { s: t(l) }) : t(l)}
            </button>
          ))}
        </div>
        {!damageMarked && <button type="button" className={`choice${noDamage ? ' on' : ''}`} onClick={() => setNoDamage(!noDamage)}><span className="grow"><b>{t('No scratches')}</b></span><span className={`check${noDamage ? ' on' : ''}`}><Check /></span></button>}
      </Check6>
      <Check6 n={6} title={t('Payment received in cash')} sub={t('{r} rent + {d} refundable deposit', { r: money(b.total), d: money(b.deposit) })} done={paid} onToggle={() => setPaid(!paid)} />

      {finished ? (
        <div className="stack">
          <p className="notice">✓ {t('Handed over')}</p>
          <section className="card"><ContractFiles bookingId={b.id} phone={b.customer?.phone} refresh={signed} emptyText={t('No contract saved for this rental.')} /></section>
          <Button full variant="glass" to={`/staff/rental/${b.id}`}>{t('Open the rental')}</Button>
          {b.customer?.phone && <Button full variant="glass" icon={<WhatsAppIcon green />} onClick={() => window.open(waLink(msg, b.customer.phone), '_blank')}>{t('Send WhatsApp to customer')}</Button>}
          <Button full onClick={() => nav('/staff')}>{t('Back to jobs')}</Button>
        </div>
      ) : (
        <Button full disabled={doneCount < 6 || b.status !== 'confirmed'} onClick={() => setSigning(true)}>{b.status === 'pending' ? t('Waiting for the office to confirm') : doneCount < 6 ? t('{n} steps left', { n: 6 - doneCount }) : t('Contract and signature')}</Button>
      )}
      {signing && (
        <ContractSign booking={b} info={contractInfo(b, { fuelOut: fuel ? t(fuel) : '', kmOut })} action={t('Sign and hand over')}
          onSigned={finish} onClose={() => setSigning(false)} />
      )}
    </Screen>
  )
}

/* ───────── Car return check ───────── */
const REFILL = { Full: 0, '¾': 10, '½': 20, '¼': 30 }
const DAMAGE = [['Small scratch', 50], ['Dent', 120], ['Big damage', 200]]

export function ReturnCheck() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, money, time, num } = useI18n()
  const q = useLoad(() => api.getBooking(id), [id])
  const b = q.data
  const [fuel, setFuel] = useState('Full')
  const [km, setKm] = useState('')
  const [dmg, setDmg] = useState(false)
  const [dmgCost, setDmgCost] = useState(50)
  const [late, setLate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!b) return
    setLate(Date.now() - new Date(b.endsAt).getTime() > 3600e3)
    if (b.kmOut && !km) setKm(String(b.kmOut))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id])

  if (q.loading && !b) return <Screen><TopBar title={t('Car return check')} /><Loading /></Screen>
  if (!b) return <Screen><TopBar title={t('Car return check')} back="/staff" /><ErrorNote error={q.error || new Error('Booking not found.')} /></Screen>

  const kmNum = parseInt(km.replace(/\D/g, ''), 10)
  const driven = isNaN(kmNum) ? t('Enter the mileage') : b.kmOut && kmNum < b.kmOut ? t('Lower than at pick-up. Check again.') : b.kmOut ? t('{n} km driven', { n: num(kmNum - b.kmOut) }) : ''
  const charges = []
  if (REFILL[fuel]) charges.push([t('Fuel refill ({f} tank)', { f: t(fuel) }), REFILL[fuel]])
  if (dmg) charges.push([t('New damage'), dmgCost])
  if (late) charges.push([t('Late return'), LATE_FEE])
  const total = charges.reduce((x, [, v]) => x + v, 0)
  const refund = b.deposit - total
  const closed = b.status === 'completed'
  const valid = !isNaN(kmNum) && (!b.kmOut || kmNum >= b.kmOut)

  async function close() {
    setBusy(true); setError(null)
    try {
      await api.closeReturn(b.id, { fuelIn: fuel, kmIn: kmNum, extraCharges: total, damageNotes: [b.damageNotes, dmg && t('New damage: {d}', { d: money(dmgCost) })].filter(Boolean).join(' · ') })
      q.reload()
    } catch (err) { setError(err) } finally { setBusy(false) }
  }

  return (
    <Screen glow="top">
      <TopBar title={t('Car return check')} back="/staff" />
      <p className="muted small" style={{ marginTop: -8 }}>{b.car?.name} · {b.car?.plate} · {b.customer?.name}</p>

      <section className="card stack">
        <b>{t('Fuel now')} <span className="faint small">· {t('was {f} at pick-up', { f: t(b.fuelOut || 'Full') })}</span></b>
        <div className={s.four} role="radiogroup" aria-label={t('Fuel now')}>
          {['Full', '¾', '½', '¼'].map((f) => <button key={f} type="button" role="radio" aria-checked={fuel === f} className={`seg-btn${fuel === f ? ' on' : ''}`} onClick={() => setFuel(f)}>{t(f)}</button>)}
        </div>
      </section>
      <section className="card stack">
        <b>{t('Mileage')} {b.kmOut ? <span className="faint small">· {t('{n} km at pick-up', { n: num(b.kmOut) })}</span> : null}</b>
        <Field label={t('Now (km)')} id="kmNow"><input id="kmNow" className="input" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} dir="ltr" /></Field>
        {driven && <p className={`small ${b.kmOut && kmNum < b.kmOut ? 'danger-text' : 'muted'}`}>{driven}</p>}
      </section>
      <section className={`card stack${dmg ? ' danger-edge' : ''}`}>
        <div className="between"><span><b>{t('New damage found')}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t('Compare with the pick-up notes')}{b.damageNotes ? ': ' + b.damageNotes : ''}</small></span><Toggle tone="danger" label={t('New damage found')} on={dmg} onChange={setDmg} /></div>
        {dmg && <div className="row" style={{ flexWrap: 'wrap' }}>{DAMAGE.map(([l, v]) => <button key={l} type="button" aria-pressed={dmgCost === v} className={`seg-btn${dmgCost === v ? ' on' : ''}`} style={{ flex: 'none', padding: '0 14px', border: '1px solid var(--glass-border)' }} onClick={() => setDmgCost(v)}>{t(l)} {money(v)}</button>)}</div>}
      </section>
      <section className={`card${late ? ' danger-edge' : ''}`}>
        <div className="between"><span><b>{t('Returned late')}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t('More than 1 hour after {time}', { time: time(b.endsAt) })}</small></span><Toggle tone="danger" label={t('Returned late')} on={late} onChange={setLate} /></div>
      </section>

      <section className="card kv">
        <div><span className="k">{t('Deposit held')}</span><span className="v">{money(b.deposit)}</span></div>
        {charges.map(([l, v]) => <div key={l}><span className="k">{l}</span><span className="v danger-text">− {money(v)}</span></div>)}
        <hr className="divider" />
        <div><span className="k">{t('Give back to customer')}</span><span className="v lime-text" style={{ fontSize: 20 }}>{money(Math.max(0, refund))}</span></div>
        {refund < 0 && <p className="small danger-text">{t('Customer owes {m} more.', { m: money(-refund) })}</p>}
      </section>

      <ErrorNote error={error} />
      {closed ? (
        <div className="stack">
          <p className="notice">✓ {t('Booking closed · car is available again')}</p>
          <Button full onClick={() => nav('/staff')}>{t('Back to jobs')}</Button>
        </div>
      ) : (
        <Button full loading={busy} disabled={!valid || b.status !== 'active'} onClick={close}>{t('Close booking & refund {m}', { m: money(Math.max(0, refund)) })}</Button>
      )}
    </Screen>
  )
}
