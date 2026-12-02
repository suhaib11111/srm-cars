import { useState } from 'react'
import { Check, ImagePlus, MessageCircle, Minus, Plus, Rotate3d, Search, X } from 'lucide-react'
import { Button, Chip } from '../../components'
import { Empty, ErrorNote, Field, Loading, StatusPill, Segmented, Stars, Toggle } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { waLink } from '../../lib/config'
import { OCCASION_TAGS } from '../../lib/occasions'
import { bookingCode, rentalDays } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import { Page, useAdminData } from './Admin'
import s from './Admin.module.css'

const KINDS = ['id_front', 'id_back', 'licence_front', 'licence_back']

/* ───────── Customers ───────── */
export function Customers() {
  const { t, money, fmt } = useI18n()
  const peopleQ = useLoad(() => api.people(), [], 10e3) // new accounts show up by themselves
  const docs = useLoad(() => api.allDocuments(), [], 30e3)
  const { all } = useAdminData()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [shown, setShown] = useState({})
  const needle = q.trim().toLowerCase()
  const customers = (peopleQ.data || []).filter((p) => p.role === 'customer')
    .filter((p) => !needle || p.fullName.toLowerCase().includes(needle) || p.phone.replace(/\s/g, '').includes(needle.replace(/\s/g, '')) || p.email.toLowerCase().includes(needle))

  async function block(p) { await api.setBlocked(p.id, !p.blocked); peopleQ.reload() }
  async function seeDocs(p) { setShown({ ...shown, [p.id]: await api.customerDocs(p.id) }) }
  async function verify(p) { await api.verifyDocs(p.id); docs.reload(); seeDocs(p) }

  return (
    <Page title={t('Customers')} sub={t('{n} customers', { n: customers.length })}>
      <label className="row card" style={{ padding: '0 16px', height: 52 }}>
        <Search size={18} aria-hidden="true" /><span className="sr-only">{t('Search customers')}</span>
        <input className="grow" style={{ background: 'none', border: 0, outline: 0, color: 'var(--text)', fontSize: 15 }} placeholder={t('Search name or phone…')} value={q} onChange={(e) => setQ(e.target.value)} />
      </label>
      <ErrorNote error={peopleQ.error} onRetry={peopleQ.reload} />
      {peopleQ.loading && !peopleQ.data ? <Loading rows={4} height={70} /> : customers.length ? (
        <div className={`${s.list} ${s.two}`}>
          {customers.map((p) => {
            const mine = all.filter((b) => b.customerId === p.id)
            const done = mine.filter((b) => b.status === 'completed')
            const spent = mine.filter((b) => ['active', 'completed'].includes(b.status)).reduce((x, b) => x + b.total, 0)
            const late = done.filter((b) => b.returnedAt && new Date(b.returnedAt) - new Date(b.endsAt) > 3600e3).length
            const last = mine.filter((b) => b.status !== 'cancelled').sort((a, z) => z.startsAt.localeCompare(a.startsAt))[0]
            const d = (docs.data || []).filter((x) => x.customerId === p.id)
            const docLabel = d.length === 4 ? (d.every((x) => x.verified) ? t('Verified') : t('Review')) : d.length ? t('{n}/4 photos', { n: d.length }) : t('No documents')
            const isOpen = open === p.id
            return (
              <article key={p.id} className={`card ${s.rowCard}`}>
                <button type="button" className={s.rowTop} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                  <span className={s.initial}>{(p.fullName || '?')[0]}</span>
                  <span className="grow"><b>{p.fullName || t('No name yet')}</b><small>{t('{n} trips · {m}', { n: done.length, m: money(spent) })}</small></span>
                  {p.blocked ? <span className="status status-cancelled">{t('Blocked')}</span> : <span className={`status ${d.length === 4 && d.every((x) => x.verified) ? 'status-confirmed' : 'status-pending'}`}>{docLabel}</span>}
                </button>
                {isOpen && (
                  <div className="stack" style={{ gap: 10 }}>
                    <dl className="kv small" style={{ margin: 0 }}>
                      <div><dt>{t('Phone')}</dt><dd dir="ltr">{p.phone || '—'}</dd></div>
                      <div><dt>{t('Email')}</dt><dd dir="ltr">{p.email || '—'}</dd></div>
                      <div><dt>{t('Last trip')}</dt><dd>{last ? `${fmt(last.startsAt, { day: 'numeric', month: 'short', year: 'numeric' })} · ${bookingCode(last.id)}` : '—'}</dd></div>
                      <div><dt>{t('Late returns')}</dt><dd className={late ? 'danger-text' : ''}>{late}</dd></div>
                    </dl>
                    {shown[p.id] && (
                      <div className="grid-2">
                        {KINDS.map((k) => { const x = shown[p.id].find((y) => y.kind === k); return x?.url ? <a key={k} href={x.url} target="_blank" rel="noreferrer"><img src={x.url} alt={t(k)} style={{ width: '100%', aspectRatio: '3/2', objectFit: 'cover', borderRadius: 12 }} /></a> : <div key={k} className="notice plain tiny">{t(k)}: {x ? t('Demo photo') : t('Missing')}</div> })}
                      </div>
                    )}
                    <div className={s.actions}>
                      {p.phone && <Button size="md" variant="glass" icon={<MessageCircle />} onClick={() => window.open(waLink(t('Hello {name} – SRM CARS', { name: p.fullName.split(' ')[0] }), p.phone), '_blank')}>{t('WhatsApp')}</Button>}
                      {d.length > 0 && <Button size="md" variant="glass" onClick={() => seeDocs(p)}>{t('See documents')}</Button>}
                      {d.length === 4 && !d.every((x) => x.verified) && <Button size="md" onClick={() => verify(p)}>{t('Mark verified')}</Button>}
                      <Button size="md" variant="glass" onClick={() => block(p)}>{p.blocked ? t('Unblock') : t('Block')}</Button>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      ) : <Empty title={t('No customers found')} />}
    </Page>
  )
}

/* ───────── Cars ───────── */
const EMPTY_CAR = { name: '', plate: '', type: 'Sedan', gearbox: 'Automatic', seats: 5, fuel: 'Petrol', pricePerDay: 40, occasions: ['Self-drive'], status: 'available' }

function CarForm({ initial, onDone }) {
  const { t } = useI18n()
  const [c, setC] = useState({ ...EMPTY_CAR, ...initial })
  const [files, setFiles] = useState([])
  const [spin, setSpin] = useState(null)
  const sp = c.specs || {}
  const setSp = (k) => (e) => setC({ ...c, specs: { ...sp, [k]: k === 'engine' ? e.target.value : (e.target.value ? +e.target.value : undefined) } })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setC({ ...c, [k]: e.target.value })
  const valid = c.name.trim().length > 2 && +c.pricePerDay > 0 && +c.seats > 0

  async function save(e) {
    e.preventDefault(); setBusy(true); setError(null)
    try { await api.saveCar({ ...c, name: c.name.trim() }, files, spin); onDone() } catch (err) { setError(err) } finally { setBusy(false) }
  }
  return (
    <form className={`card ${s.form}`} onSubmit={save}>
      <Field label={t('Name with model year')} id="cn"><input id="cn" className="input" placeholder="Toyota Camry 2024" value={c.name} onChange={set('name')} /></Field>
      <Field label={t('Plate')} id="cp"><input id="cp" className="input" placeholder="12-A 4401" value={c.plate || ''} onChange={set('plate')} dir="ltr" /></Field>
      <Field label={t('Type')} id="ct"><select id="ct" className="input" value={c.type} onChange={set('type')}>{['Economy', 'Sedan', 'SUV', 'Luxury', 'Van'].map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
      <Field label={t('Gearbox')} id="cg"><select id="cg" className="input" value={c.gearbox} onChange={set('gearbox')}>{['Automatic', 'Manual'].map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
      <Field label={t('Seats')} id="cs"><input id="cs" className="input" type="number" min="2" max="20" value={c.seats} onChange={set('seats')} /></Field>
      <Field label={t('Fuel')} id="cf"><select id="cf" className="input" value={c.fuel} onChange={set('fuel')}>{['Petrol', 'Diesel', 'Hybrid', 'Electric'].map((x) => <option key={x} value={x}>{t(x)}</option>)}</select></Field>
      <Field label={sp.monthIn || sp.monthOut ? t('Extra day after the month ($)') : t('Price per day ($)')} id="cpr"><input id="cpr" className="input" type="number" min="1" value={c.pricePerDay} onChange={set('pricePerDay')} /></Field>
      <Field label={t('Per month, inside the city ($)')} id="cmi"><input id="cmi" className="input" type="number" min="0" value={sp.monthIn || ''} onChange={setSp('monthIn')} /></Field>
      <Field label={t('Per month, outside the city ($)')} id="cmo"><input id="cmo" className="input" type="number" min="0" value={sp.monthOut || ''} onChange={setSp('monthOut')} /></Field>
      <Field label={t('Status')} id="cst"><select id="cst" className="input" value={c.status} onChange={set('status')} disabled={c.status === 'rented'}>{['available', 'maintenance', ...(c.status === 'rented' ? ['rented'] : [])].map((x) => <option key={x} value={x}>{t(x === 'available' ? 'Available' : x === 'maintenance' ? 'In the garage' : 'Rented')}</option>)}</select></Field>
      <Field label={t('Power (hp)')} id="chp"><input id="chp" className="input" type="number" min="0" value={sp.power || ''} onChange={setSp('power')} /></Field>
      <Field label={t('Top speed (km/h)')} id="cts"><input id="cts" className="input" type="number" min="0" value={sp.topSpeed || ''} onChange={setSp('topSpeed')} /></Field>
      <Field label={t('Engine')} id="cen"><input id="cen" className="input" placeholder="3.0L turbo inline-6" value={sp.engine || ''} onChange={setSp('engine')} /></Field>
      <div className={`${s.full} stack`} style={{ gap: 8 }}>
        <span className="field-label">{t('Good for')}</span>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          {OCCASION_TAGS.map((o) => { const on = c.occasions.includes(o); return <Chip key={o} tone="lime" selected={on} onClick={() => setC({ ...c, occasions: on ? c.occasions.filter((x) => x !== o) : [...c.occasions, o] })}>{t(o)}</Chip> })}
        </div>
      </div>
      <label className={`${s.full} choice`} style={{ cursor: 'pointer' }}>
        <span className="ico"><ImagePlus /></span>
        <span className="grow"><b>{t('Add photos')}</b><small>{files.length ? t('{n} new photos ready', { n: files.length }) : t('{n} photos now. First photo shows in lists.', { n: (c.photos || []).length })}</small></span>
        <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => setFiles([...e.target.files])} />
      </label>
      {c.canSpin !== false && (
        <label className={`${s.full} choice`} style={{ cursor: 'pointer' }}>
          <span className="ico"><Rotate3d /></span>
          <span className="grow"><b>{t('360° photos')}</b><small>{spin ? t('{n} angles ready, in file-name order', { n: spin.length }) : (c.spin || []).length ? t('{n} angles now. Choose new ones to replace them.', { n: c.spin.length }) : t('Walk around the car and take 24–36 photos at the same height, then choose them all.')}</small></span>
          <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => setSpin([...e.target.files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })))} />
        </label>
      )}
      <ErrorNote error={error} />
      <div className={`${s.full} ${s.actions}`}>
        <Button variant="glass" onClick={onDone}>{t('Cancel')}</Button>
        <Button type="submit" loading={busy} disabled={!valid}>{initial?.id ? t('Save car') : t('Add car')}</Button>
      </div>
    </form>
  )
}

export function Cars() {
  const { t, money, dayTime } = useI18n()
  const { cars, fleet, reload } = useAdminData()
  const [f, setF] = useState('all')
  const [edit, setEdit] = useState(null) // car id, 'new' or null
  const list = fleet.filter((c) => f === 'all' || c.status === f)
  async function price(c, d) { await api.saveCar({ ...c, pricePerDay: Math.max(1, c.pricePerDay + d) }, []); reload() }
  async function garage(c) { await api.saveCar({ ...c, status: c.status === 'maintenance' ? 'available' : 'maintenance' }, []); reload() }
  return (
    <Page title={t('Cars')} sub={t('Prices change the app straight away')} right={edit !== 'new' && <Button size="md" icon={<Plus />} onClick={() => setEdit('new')}>{t('Add a car')}</Button>}>
      {edit === 'new' && <CarForm onDone={() => { setEdit(null); reload() }} />}
      <div className="hscroll" style={{ marginInline: 0, padding: 0 }}>
        {['all', 'available', 'rented', 'maintenance'].map((x) => <Chip key={x} tone="lime" selected={f === x} onClick={() => setF(x)}>{t(x === 'all' ? 'All' : x === 'maintenance' ? 'In the garage' : x[0].toUpperCase() + x.slice(1))} {x === 'all' ? fleet.length : fleet.filter((c) => c.status === x).length}</Chip>)}
      </div>
      <ErrorNote error={cars.error} onRetry={reload} />
      {cars.loading && !cars.data ? <Loading rows={4} /> : list.length ? (
        <div className={`${s.list} ${s.two}`}>
          {list.map((c) => edit === c.id ? <CarForm key={c.id} initial={c} onDone={() => { setEdit(null); reload() }} /> : (
            <article key={c.id} className={`card ${s.rowCard}`}>
              <div className="between">
                <span><b>{c.name}</b><small className="faint" style={{ display: 'block', fontSize: 12 }} dir="ltr">{c.plate || '—'}</small></span>
                <StatusPill status={c.status} />
              </div>
              {c.back && <p className="small muted">{t('Back {time}', { time: dayTime(c.back) })}</p>}
              <div className="between">
                <span className="small muted">{c.specs?.monthIn || c.specs?.monthOut ? `${money(c.specs.monthIn || c.specs.monthOut)}${t('/month')} · ${t('extra day')}` : t('Price per day')}</span>
                <div className="stepper">
                  <button type="button" aria-label={t('Lower price')} onClick={() => price(c, -5)}><Minus /></button>
                  <b>{money(c.pricePerDay)}</b>
                  <button type="button" aria-label={t('Raise price')} onClick={() => price(c, 5)}><Plus /></button>
                </div>
              </div>
              <div className={s.actions}>
                {c.status !== 'rented' && <Button size="md" variant="glass" onClick={() => garage(c)}>{c.status === 'maintenance' ? t('Back from garage') : t('Send to garage')}</Button>}
                <Button size="md" variant="glass" onClick={() => setEdit(c.id)}>{t('Edit')}</Button>
              </div>
            </article>
          ))}
        </div>
      ) : <Empty title={t('No cars yet')} text={t('Add your first car to show it in the app.')} />}
    </Page>
  )
}

/* ───────── Staff & roles ───────── */
const ROLES = ['owner', 'manager', 'staff', 'driver']
const PERMS = ['See bookings and calendar', 'Hand over and check cars', 'Approve or reject bookings', 'Change prices and cars', 'See sales and reports', 'Manage staff']
const CAN = { owner: [1, 1, 1, 1, 1, 1], manager: [1, 1, 1, 1, 1, 0], staff: [1, 1, 0, 0, 0, 0], driver: [1, 0, 0, 0, 0, 0] }

export function Staff() {
  const { t } = useI18n()
  const { profile } = useApp()
  const q = useLoad(() => api.people(), [])
  const [open, setOpen] = useState(null)
  const [email, setEmail] = useState('')
  const [msg, setMsg] = useState(null)
  const [error, setError] = useState(null)
  const team = (q.data || []).filter((p) => p.role !== 'customer').sort((a, z) => ROLES.indexOf(a.role) - ROLES.indexOf(z.role))
  const amOwner = profile?.role === 'owner'

  async function role(p, r) {
    setError(null)
    try { await api.setRole(p.id, r); q.reload() } catch (err) { setError(err) }
  }
  async function add(e) {
    e.preventDefault(); setMsg(null); setError(null)
    const p = await api.findPerson(email)
    if (!p) { setMsg(t('No account with that email. Ask them to sign in to the app once, then try again.')); return }
    if (p.role !== 'customer') { setMsg(t('{name} is already on the team.', { name: p.fullName || p.email })); return }
    try { await api.setRole(p.id, 'staff'); setEmail(''); setMsg(t('{name} is now staff.', { name: p.fullName || p.email })); q.reload() } catch (err) { setError(err) }
  }

  return (
    <Page title={t('Staff & roles')} sub={t('{n} on shift now', { n: team.filter((p) => p.onShift).length })}>
      <ErrorNote error={error} />
      {q.loading && !q.data ? <Loading rows={3} height={70} /> : (
        <div className={`${s.list} ${s.two}`}>
          {team.map((p) => {
            const isOpen = open === p.id
            const editable = p.id !== profile?.id && (amOwner || !['owner', 'manager'].includes(p.role))
            return (
              <article key={p.id} className={`card ${s.rowCard}`}>
                <button type="button" className={s.rowTop} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                  <span className={s.initial}>{(p.fullName || '?')[0]}</span>
                  <span className="grow"><b>{p.fullName || p.email}</b><small className="row" style={{ gap: 6 }}><span className={`${s.dot}${p.onShift ? ' ' + s.on : ''}`} />{p.onShift ? t('On shift') : t('Off shift')}</small></span>
                  <span className="status status-confirmed">{t(p.role[0].toUpperCase() + p.role.slice(1))}</span>
                </button>
                {isOpen && (
                  <div className="stack" style={{ gap: 10 }}>
                    {editable ? (
                      <div className="row" role="radiogroup" aria-label={t('Role')} style={{ flexWrap: 'wrap' }}>
                        {ROLES.filter((r) => amOwner || !['owner', 'manager'].includes(r)).map((r) => <Chip key={r} tone="lime" selected={p.role === r} onClick={() => role(p, r)}>{t(r[0].toUpperCase() + r.slice(1))}</Chip>)}
                        <Chip onClick={() => role(p, 'customer')} icon={<X />}>{t('Remove from team')}</Chip>
                      </div>
                    ) : <p className="small faint">{p.id === profile?.id ? t('This is you.') : t('Only the owner can change this person.')}</p>}
                    <ul className={s.perms}>
                      {PERMS.map((x, i) => <li key={x} className={CAN[p.role]?.[i] ? s.yes : ''}>{CAN[p.role]?.[i] ? <Check /> : <X />}{t(x)}</li>)}
                    </ul>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
      <form className="card stack" onSubmit={add}>
        <b>{t('Add staff')}</b>
        <p className="small muted">{t('They sign in to the app once with their email, then you add them here.')}</p>
        <div className="row">
          <input className="input grow" type="email" placeholder="name@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" aria-label={t('Email')} />
          <Button size="md" type="submit" disabled={!email.includes('@')}>{t('Add')}</Button>
        </div>
        {msg && <p className="small lime-text" role="status">{msg}</p>}
      </form>
    </Page>
  )
}

/* ───────── Extras & promos ───────── */
export function Promos() {
  const { t, money, dayTime, fmt } = useI18n()
  const [tab, setTab] = useState('ext')
  const ext = useLoad(() => api.extensions(), [])
  const extras = useLoad(() => api.allExtras(), [])
  const promos = useLoad(() => api.allPromos(), [])
  const settings = useLoad(() => api.getSettings(), [])
  const reviews = useLoad(() => api.allReviews(), [])
  const { all } = useAdminData()
  const [draft, setDraft] = useState(null)
  const [reply, setReply] = useState({})
  const [error, setError] = useState(null)

  const now = new Date()
  const thisMonth = all.filter((b) => ['active', 'completed', 'confirmed'].includes(b.status) && new Date(b.startsAt).getMonth() === now.getMonth() && new Date(b.startsAt).getFullYear() === now.getFullYear())
  const earned = thisMonth.reduce((x, b) => x + (extras.data || []).filter((e) => b.extras.includes(e.id)).reduce((y, e) => y + (e.per === 'day' ? e.price * rentalDays(b.startsAt, b.endsAt) : e.price), 0), 0)
  const used = (code) => all.filter((b) => b.promoCode === code && b.status !== 'cancelled').length
  const picked = (id) => thisMonth.filter((b) => b.extras.includes(id)).length
  const run = async (fn) => { setError(null); try { await fn() } catch (err) { setError(err) } }

  return (
    <Page title={t('Extras & promos')} sub={t('Extras earned this month: {m}', { m: money(earned) })}>
      <Segmented label={t('Section')} value={tab} onChange={setTab} options={[
        { value: 'ext', label: t('Extensions'), badge: (ext.data || []).filter((e) => e.status === 'pending').length || null },
        { value: 'add', label: t('Add-ons') }, { value: 'codes', label: t('Codes') }, { value: 'rev', label: t('Reviews') },
      ]} />
      <ErrorNote error={error} />

      {tab === 'ext' && (ext.loading && !ext.data ? <Loading rows={2} /> : (ext.data || []).length ? (
        <div className={`${s.list} ${s.two}`}>
          {ext.data.map((x) => (
            <article key={x.id} className={`card ${s.rowCard}`}>
              <div className="between"><b>{x.booking?.customer?.name} · {x.booking?.car?.model}</b><b className="lime-text">+{money(x.price)}</b></div>
              <p className="small muted">{t('+{n} day(s) · new return {time}', { n: x.days, time: dayTime(x.newEndsAt) })} · {bookingCode(x.booking?.id)}</p>
              {x.status === 'pending'
                ? <div className={s.actions}><Button size="md" variant="glass" onClick={() => run(async () => { await api.decideExtension(x.id, false); ext.reload() })}>{t('Decline')}</Button><Button size="md" onClick={() => run(async () => { await api.decideExtension(x.id, true); ext.reload() })}>{t('Approve')}</Button></div>
                : <StatusPill status={x.status} />}
            </article>
          ))}
        </div>
      ) : <Empty title={t('No extension requests')} />)}

      {tab === 'add' && (extras.loading && !extras.data ? <Loading rows={3} /> : (
        <div className={`${s.list} ${s.two}`}>
          {(extras.data || []).map((e) => (
            <article key={e.id} className={`card ${s.rowCard}`}>
              <div className="between"><span><b>{t(e.name)}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{e.per === 'day' ? t('per day') : t('one time')} · {t('picked {n}× this month', { n: picked(e.id) })}</small></span>
                <Toggle label={t('On or off')} on={e.active} onChange={(v) => run(async () => { await api.saveExtra(e.id, { active: v }); extras.reload() })} /></div>
              <div className="between"><span className="small muted">{t('Price')}</span>
                <div className="stepper">
                  <button type="button" aria-label={t('Lower price')} onClick={() => run(async () => { await api.saveExtra(e.id, { price: Math.max(0, e.price - 1) }); extras.reload() })}><Minus /></button>
                  <b>{money(e.price)}</b>
                  <button type="button" aria-label={t('Raise price')} onClick={() => run(async () => { await api.saveExtra(e.id, { price: e.price + 1 }); extras.reload() })}><Plus /></button>
                </div></div>
            </article>
          ))}
        </div>
      ))}

      {tab === 'codes' && (
        <>
          <section className="card between">
            <span><b>{t('Loyalty: every 5th day free')}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t('{n} free days used', { n: all.filter((b) => b.freeDay && b.status !== 'cancelled').length })}</small></span>
            <Toggle label={t('Loyalty on or off')} on={settings.data?.loyalty !== false} onChange={(v) => run(async () => { await api.setSetting('loyalty', v); settings.reload() })} />
          </section>
          {(promos.data || []).map((p) => (
            <section key={p.code} className="card between">
              <span><b dir="ltr">{p.code}</b><small className="faint" style={{ display: 'block', fontSize: 12 }}>{t(p.title)} · {t('used {n}×', { n: used(p.code) })}{p.validUntil ? ' · ' + t('Until {date}', { date: fmt(p.validUntil, { day: 'numeric', month: 'short' }) }) : ''}</small></span>
              <Toggle label={t('Turn {code} on or off', { code: p.code })} on={p.active} onChange={(v) => run(async () => { await api.savePromo({ ...p, active: v }); promos.reload() })} />
            </section>
          ))}
          {draft ? (
            <form className={`card ${s.form}`} onSubmit={(e) => { e.preventDefault(); run(async () => { await api.savePromo(draft); setDraft(null); promos.reload() }) }}>
              <Field label={t('Code')} id="pc"><input id="pc" className="input" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/\s/g, '') })} dir="ltr" placeholder="EID20" /></Field>
              <Field label={t('Title customers see')} id="pt"><input id="pt" className="input" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t('20% off for Eid')} /></Field>
              <Field label={t('Type')} id="pk"><select id="pk" className="input" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}><option value="percent">{t('% off')}</option><option value="free_day">{t('Free days')}</option></select></Field>
              <Field label={draft.kind === 'percent' ? t('Percent off') : t('Free days')} id="pv"><input id="pv" className="input" type="number" min="1" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} /></Field>
              <Field label={t('Only for occasion')} id="po"><select id="po" className="input" value={draft.occasion || ''} onChange={(e) => setDraft({ ...draft, occasion: e.target.value || null })}><option value="">{t('Any')}</option>{OCCASION_TAGS.map((o) => <option key={o} value={o}>{t(o)}</option>)}</select></Field>
              <Field label={t('Valid until')} id="pu"><input id="pu" className="input" type="date" value={draft.validUntil || ''} onChange={(e) => setDraft({ ...draft, validUntil: e.target.value || null })} /></Field>
              <div className={`${s.full} ${s.actions}`}><Button variant="glass" onClick={() => setDraft(null)}>{t('Cancel')}</Button><Button type="submit" disabled={!draft.code || !draft.title || !(+draft.value > 0)}>{t('Save code')}</Button></div>
            </form>
          ) : <Button variant="glass" icon={<Plus />} onClick={() => setDraft({ code: '', title: '', kind: 'percent', value: 10, occasion: null, validUntil: null, active: true })}>{t('New promo code')}</Button>}
        </>
      )}

      {tab === 'rev' && (reviews.loading && !reviews.data ? <Loading rows={3} /> : (reviews.data || []).length ? (
        <>
          <section className="card between">
            <span><b style={{ fontSize: 28 }}>{(reviews.data.reduce((x, r) => x + r.rating, 0) / reviews.data.length).toFixed(1)}</b> <span className="small muted">{t('average from {n} trips', { n: reviews.data.length })}</span></span>
          </section>
          <div className={`${s.list} ${s.two}`}>
            {reviews.data.map((r) => (
              <article key={r.id} className={`card ${s.rowCard}`} style={r.hidden ? { opacity: 0.55 } : undefined}>
                <div className="between"><b>{r.name} · {r.car}</b><Stars value={r.rating} /></div>
                {r.comment && <p className="small muted">{r.comment}</p>}
                {r.reply && <p className="small lime-text">{t('Your reply')}: {r.reply}</p>}
                <div className="row">
                  <input className="input grow" style={{ height: 44 }} placeholder={t('Write a reply…')} value={reply[r.id] ?? ''} onChange={(e) => setReply({ ...reply, [r.id]: e.target.value })} aria-label={t('Reply')} />
                  <Button size="md" variant="glass" disabled={!(reply[r.id] || '').trim()} onClick={() => run(async () => { await api.updateReview(r.id, { reply: reply[r.id].trim() }); setReply({ ...reply, [r.id]: '' }); reviews.reload() })}>{t('Reply')}</Button>
                </div>
                <Button size="md" variant="glass" onClick={() => run(async () => { await api.updateReview(r.id, { hidden: !r.hidden }); reviews.reload() })}>{r.hidden ? t('Show again') : t('Hide review')}</Button>
              </article>
            ))}
          </div>
        </>
      ) : <Empty title={t('No reviews yet')} />)}
    </Page>
  )
}
