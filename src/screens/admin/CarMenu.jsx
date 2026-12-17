// Edit the car menu (staff page): every car with its photo and information, and the editor.
// The editor shows the real customer card (CarCard) next to the form, so staff see each change the way customers will.
// Removing a car hides it and keeps its bookings and sales; it can be put back.
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Clock, Cog, Fuel, ImagePlus, Pencil, Plus, Rotate3d, Search, Trash2, Undo2, Users, Wrench, X, Zap } from 'lucide-react'
import { BrandLogo, Button, CarCard, CarSilhouette, Chip } from '../../components'
import { Empty, ErrorNote, Loading, Stepper } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { asset } from '../../lib/asset'
import { imgProps, splitName } from '../../lib/brands'
import { OCCASION_TAGS } from '../../lib/occasions'
import { isMonthly, priceOf } from '../../lib/pricing'
import { Page, useAdminData } from './Admin'
import s from './CarMenu.module.css'

const TYPES = ['Economy', 'Sedan', 'SUV', 'Luxury', 'Van']
const FUELS = ['Petrol', 'Diesel', 'Hybrid', 'Electric']
const GEARS = ['Automatic', 'Manual']
const IMAGES = 'image/jpeg,image/png,image/webp' // iPhones turn HEIC photos into JPEG for this list

export function Cars() {
  const { t } = useI18n()
  const { cars, everyCar, all, reload } = useAdminData()
  const [params, setParams] = useSearchParams()
  const [toast, setToast] = useState(null) // { text, undo }
  const edit = params.get('edit') // car id, 'new' or null
  const open = (id) => { setParams(id ? { edit: String(id) } : {}); window.scrollTo({ top: 0 }) }
  const car = everyCar.find((c) => String(c.id) === edit)

  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(id)
  }, [toast])

  const loading = cars.loading && !cars.data
  return (
    <>
      {edit && !loading && (edit === 'new' || car)
        ? <Editor key={edit} initial={car} onCancel={() => open(null)} onSaved={(text) => { open(null); reload(); setToast({ text }) }} />
        : <List cars={everyCar} bookings={all} loading={loading} error={cars.error} reload={reload} open={open} say={setToast} />}
      <div className={s.toastWrap} role="status">
        {toast && (
          <p className={s.toast}>
            <span>{toast.text}</span>
            {toast.undo && <button type="button" onClick={() => { toast.undo(); setToast(null) }}>{t('Undo')}</button>}
          </p>
        )}
      </div>
    </>
  )
}

/* ───────── every car ───────── */
function List({ cars, bookings, loading, error, reload, open, say }) {
  const { t } = useI18n()
  const [f, setF] = useState('all')
  const [q, setQ] = useState('')
  const outNow = (c) => bookings.some((b) => b.carId === c.id && b.status === 'active')
  const stateOf = (c) => (c.removed ? 'removed' : outNow(c) ? 'rented' : c.status === 'maintenance' ? 'garage' : 'free')
  const count = (x) => cars.filter((c) => (x === 'all' ? !c.removed : stateOf(c) === x)).length
  const needle = q.trim().toLowerCase()
  const shown = cars
    .filter((c) => (f === 'all' ? !c.removed : stateOf(c) === f))
    .filter((c) => !needle || `${c.name} ${c.plate || ''}`.toLowerCase().includes(needle))
  const filters = [['all', 'All'], ['free', 'Available'], ['rented', 'Rented'], ['garage', 'In the garage'], ...(count('removed') || f === 'removed' ? [['removed', 'Removed']] : [])]

  return (
    <Page
      title={t('Edit the car menu')}
      sub={t('Customers see every change straight away.')}
      right={<Button size="md" icon={<Plus />} onClick={() => open('new')}>{t('Add a car')}</Button>}
    >
      <div className={s.tools}>
        <div className={s.filters} role="group" aria-label={t('Show')}>
          {filters.map(([v, l]) => <Chip key={v} tone="lime" group="carmenu" selected={f === v} onClick={() => setF(v)}>{t(l)} {count(v)}</Chip>)}
        </div>
        <label className={s.search}>
          <Search aria-hidden="true" />
          <span className="sr-only">{t('Find a car')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Car or plate')} />
        </label>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading ? <Loading rows={3} height={300} /> : shown.length ? (
        <div className={s.grid}>
          {shown.map((c) => (
            <Tile key={c.id} car={c} state={stateOf(c)} reload={reload} open={open} say={say}
              upcoming={bookings.filter((b) => b.carId === c.id && ['pending', 'confirmed'].includes(b.status)).length} />
          ))}
        </div>
      ) : cars.length ? <Empty title={t('No cars here')} text={t('Try another filter.')} />
        : <Empty title={t('No cars yet')} text={t('Add your first car to show it in the app.')} action={<Button size="md" icon={<Plus />} onClick={() => open('new')}>{t('Add a car')}</Button>} />}
    </Page>
  )
}

function Tile({ car, state, upcoming, reload, open, say }) {
  const { t, money, dayTime } = useI18n()
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const name = car.model || car.name
  const { amount, unit } = priceOf(car)
  const src = car.photos?.[0]
  const { removed: _r, ...specs } = car.specs || {}

  async function change(patch, text, undo) {
    setBusy(true); setError(null)
    try {
      await api.patchCar(car.id, patch)
      setAsk(false); reload()
      say({ text, undo: undo && (() => api.patchCar(car.id, undo).then(reload, (e) => say({ text: t(e.message) }))) })
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const back = { status: 'available', specs }
  const remove = () => change({ status: 'maintenance', specs: { ...specs, removed: true } }, t('{car} is off the menu.', { car: name }), { status: car.status, specs })
  const putBack = () => change(back, t('{car} is back in the menu.', { car: name }))
  const garage = () => (car.status === 'maintenance'
    ? change({ status: 'available' }, t('{car} is back in the menu.', { car: name }))
    : change({ status: 'maintenance' }, t('{car} is in the garage. Customers don’t see it.', { car: name }), { status: 'available' }))

  return (
    <article className={`${s.tile}${state === 'removed' || state === 'garage' ? ' ' + s.hidden : ''}`}>
      <button type="button" className={s.photo} onClick={() => open(car.id)} aria-label={t('Edit {car}', { car: car.name })}>
        {src ? <img {...imgProps(src, '320px')} alt="" loading="lazy" /> : <CarSilhouette />}
        {car.type && <span className={s.type}>{t(car.type)}</span>}
        <span className={s.logo}><BrandLogo brand={car.brand} color size={20} /></span>
        {state !== 'free' && <span className={s.sticker}>{t({ rented: 'RENTED', garage: 'GARAGE', removed: 'REMOVED' }[state])}</span>}
      </button>
      <div className={s.body}>
        <div className={s.head}>
          <div className={s.title}>
            <h2>{name}</h2>
            <p><span>{car.year || t('No year')}</span><span className={s.plate} dir="ltr">{car.plate || t('No plate')}</span></p>
          </div>
          <p className={s.price}><bdi>{money(amount)}</bdi><small>{t(unit)}</small></p>
        </div>
        <ul className={s.facts}>
          <li><Users aria-hidden="true" />{t('{n} seats', { n: car.seats })}</li>
          <li><Fuel aria-hidden="true" />{t(car.fuel || 'Petrol')}</li>
          <li><Cog aria-hidden="true" />{t(car.gearbox || 'Automatic')}</li>
          {car.specs?.power ? <li><Zap aria-hidden="true" /><bdi>{t('{n} hp', { n: car.specs.power })}</bdi></li> : null}
        </ul>
        {car.specs?.monthOut && car.specs.monthOut !== car.specs.monthIn ? <p className={s.note}>{t('Outside the city {p} a month', { p: money(car.specs.monthOut) })}</p> : null}
        {state === 'rented' && car.back && <p className={s.note}><Clock aria-hidden="true" />{t('Back {time}', { time: dayTime(car.back) })}</p>}
        <ErrorNote error={error} />

        {ask ? (
          <div className={s.confirm} role="group" aria-label={t('Remove {car} from the menu?', { car: name })}>
            <p><b>{t('Remove {car} from the menu?', { car: name })}</b> {t('Customers won’t see it. You can put it back later.')}</p>
            {upcoming > 0 && <p className={s.warn}>{t('{n} upcoming bookings for this car stay. Call those customers.', { n: upcoming })}</p>}
            <div className={s.acts}>
              <button type="button" className={`${s.act} ${s.danger}`} onClick={remove} disabled={busy}>{t('Remove car')}</button>
              <button type="button" className={s.act} onClick={() => setAsk(false)} disabled={busy} autoFocus>{t('Keep car')}</button>
            </div>
          </div>
        ) : state === 'removed' ? (
          <div className={s.acts}>
            <button type="button" className={`${s.act} ${s.main}`} onClick={putBack} disabled={busy}><Undo2 aria-hidden="true" />{t('Put back in the menu')}</button>
          </div>
        ) : (
          <div className={s.acts}>
            <button type="button" className={`${s.act} ${s.main}`} onClick={() => open(car.id)}><Pencil aria-hidden="true" />{t('Edit')}</button>
            {state !== 'rented' && <button type="button" className={s.act} onClick={garage} disabled={busy}><Wrench aria-hidden="true" />{state === 'garage' ? t('Out of garage') : t('To garage')}</button>}
            {state !== 'rented' && <button type="button" className={`${s.act} ${s.trash}`} onClick={() => setAsk(true)} disabled={busy}><Trash2 aria-hidden="true" />{t('Remove')}</button>}
          </div>
        )}
      </div>
    </article>
  )
}

/* ───────── add / edit one car, with the customer card next to the form ───────── */
const start = (c) => {
  const sp = c?.specs || {}
  return {
    name: c?.model || c?.name || '', year: c?.year || '', plate: c?.plate || '', type: c?.type || 'Sedan', gearbox: c?.gearbox || 'Automatic',
    fuel: c?.fuel || 'Petrol', seats: c?.seats || 5, pricePerDay: c?.pricePerDay || '', by: isMonthly(sp) ? 'month' : 'day',
    monthIn: sp.monthIn || sp.monthOut || '', monthOut: (sp.monthOut !== sp.monthIn && sp.monthIn && sp.monthOut) || '', power: sp.power || '', topSpeed: sp.topSpeed || '', engine: sp.engine || '',
    occasions: c?.occasions || ['Self-drive'],
  }
}

function Editor({ initial, onCancel, onSaved }) {
  const { t } = useI18n()
  const first = useRef(start(initial)).current
  const [c, setC] = useState(first)
  // photos in order: { path, url } already saved, or { file, url } new; the first one is the main photo
  const firstPics = useRef((initial?.photos || []).map((url, i) => ({ url, path: initial.photoPaths?.[i] ?? url }))).current
  const [pics, setPics] = useState(firstPics)
  const [spin, setSpin] = useState(null)
  const [bad, setBad] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [leaving, setLeaving] = useState(false)
  const [hot, setHot] = useState(null) // the part of the form the card just pointed at
  const form = useRef(null), card = useRef(null), picker = useRef(null)
  const dirty = JSON.stringify(c) !== JSON.stringify(first) || pics !== firstPics || !!spin

  const put = (patch) => { setC((x) => ({ ...x, ...patch })); setBad((b) => Object.fromEntries(Object.entries(b).filter(([k]) => !(k in patch)))); setLeaving(false) }
  const set = (k) => (e) => put({ [k]: e.target.value })
  const addPics = (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) setPics((p) => [...p, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))]) }

  // "toyota camry 2024" → Toyota Camry + 2024
  function tidyName() {
    const n = splitName(c.name.trim().replace(/\s+/g, ' '))
    const name = n.full === n.full.toLowerCase() ? n.full.replace(/(^|[\s-])\p{Ll}/gu, (x) => x.toUpperCase()) : n.full
    if (name !== c.name || n.year) put({ name, ...(n.year ? { year: n.year } : {}) })
  }

  const num = (v) => (+v > 0 ? +v : undefined)
  const month = c.by === 'month'
  const specs = JSON.parse(JSON.stringify({ // JSON drops the empty ones
    ...initial?.specs, power: num(c.power), topSpeed: num(c.topSpeed), engine: c.engine.trim() || undefined,
    monthIn: month ? num(c.monthIn) : undefined, monthOut: month ? num(c.monthOut) || num(c.monthIn) : undefined,
  }))
  const typed = c.name.trim()
  const preview = {
    name: typed || t('Car name'), brand: typed ? undefined : 'SRM', year: c.year || t('Year'), type: c.type, gearbox: c.gearbox, fuel: c.fuel, seats: +c.seats,
    pricePerDay: month ? 0 : +c.pricePerDay || 0, specs: month && !specs.monthIn ? { ...specs, monthIn: 0 } : specs, photos: pics.length ? [pics[0].url] : [], rating: initial?.rating,
  }

  /** Tap a part of the card → go to the fields behind it */
  function fromCard(e) {
    const part = [...card.current.querySelectorAll('[data-part]')].filter((el) => {
      const r = el.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
    }).pop()?.dataset.part
    if (!part) return
    if (part === 'photo' && !pics.length) { picker.current.click(); return }
    goTo(part)
  }
  function goTo(part) {
    const box = form.current.querySelector(`[data-edit="${part}"]`)
    if (!box) return
    box.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    const field = box.querySelector('input.input') || box.querySelector('input:checked, button')
    field?.focus({ preventScroll: true })
    setHot(part); setTimeout(() => setHot((h) => (h === part ? null : h)), 1400)
  }

  async function save(e) {
    e.preventDefault()
    const miss = {}
    if (typed.length < 2) miss.name = t('Write the car’s name, like Toyota Camry.')
    if (!/^(19|20)\d{2}$/.test(String(c.year).trim())) miss.year = t('Write the year with 4 digits, like 2024.')
    if (month && !num(c.monthIn)) miss.monthIn = t('Add the monthly price.')
    if (!num(c.pricePerDay)) miss.pricePerDay = month ? t('Add the price of one extra day.') : t('Add the price per day.')
    setBad(miss)
    if (Object.keys(miss).length) { goTo(miss.name || miss.year ? 'name' : 'price'); return }
    setBusy(true); setError(null)
    try {
      await api.saveCar({
        id: initial?.id, name: `${typed} ${String(c.year).trim()}`, plate: c.plate.trim(), type: c.type, gearbox: c.gearbox, seats: +c.seats, fuel: c.fuel,
        pricePerDay: +c.pricePerDay, occasions: c.occasions, specs,
      }, pics, spin)
      const offMenu = initial && (initial.removed || initial.status === 'maintenance')
      onSaved(offMenu ? t('{car} saved. Customers don’t see it yet.', { car: typed }) : initial ? t('{car} saved. Customers see it now.', { car: typed }) : t('{car} added. Customers see it now.', { car: typed }))
    } catch (err) { setError(err); setBusy(false) }
  }

  const sec = (part) => ({ 'data-edit': part, className: `${s.sec}${hot === part ? ' ' + s.hot : ''}` })
  const err = (k) => bad[k] && <small className={s.bad} id={`car-${k}-bad`} role="alert">{bad[k]}</small>
  const aria = (k) => (bad[k] ? { 'aria-invalid': true, 'aria-describedby': `car-${k}-bad` } : {})

  return (
    <Page title={initial ? t('Edit {car}', { car: initial.model || initial.name }) : t('Add a car')} sub={t('The card shows what customers will see. Tap a part of it to change it.')}>
      <form ref={form} className={s.editor} onSubmit={save} noValidate>
        <aside className={s.side} aria-label={t('What customers see')}>
          <h2>{t('What customers see')}</h2>
          <div ref={card} className={s.card} onClick={fromCard}>
            <div inert><CarCard car={preview} onToggleSave={() => {}} to="/" rented={!!initial?.back} /></div>
          </div>
        </aside>

        <div className={s.fields}>
          <section {...sec('photo')}>
            <h2>{t('Photos')}</h2>
            <ul className={s.pics}>
              {pics.map((p, i) => (
                <li key={p.url}>
                  <img src={asset(p.url)} alt={t('Photo {n}', { n: i + 1 })} />
                  {i === 0 ? <span className={s.mainPic}>{t('Main photo')}</span>
                    : <button type="button" className={s.makeMain} onClick={() => setPics([p, ...pics.filter((x) => x !== p)])}>{t('Make main')}</button>}
                  <button type="button" className={s.dropPic} aria-label={t('Remove photo {n}', { n: i + 1 })} onClick={() => setPics(pics.filter((x) => x !== p))}><X aria-hidden="true" /></button>
                </li>
              ))}
              <li>
                <button type="button" className={s.addPic} onClick={() => picker.current.click()}><ImagePlus aria-hidden="true" />{pics.length ? t('Add more') : t('Add a photo')}</button>
                <input ref={picker} type="file" accept={IMAGES} multiple hidden onChange={addPics} />
              </li>
            </ul>
            <p className={s.hint}>{t('Best: the whole car from the front corner, on a plain or see-through background (PNG).')}</p>
          </section>

          <section {...sec('name')}>
            <h2>{t('Name')}</h2>
            <div className={s.nameRow}>
              <label className="field" htmlFor="car-name"><span className="field-label">{t('Car name')}</span>
                <input id="car-name" className="input" autoComplete="off" autoCapitalize="words" placeholder="Toyota Camry" value={c.name} onChange={set('name')} onBlur={tidyName} {...aria('name')} />{err('name')}</label>
              <label className="field" htmlFor="car-year"><span className="field-label">{t('Model year')}</span>
                <input id="car-year" className="input" inputMode="numeric" maxLength={4} autoComplete="off" placeholder="2024" value={c.year} onChange={(e) => put({ year: e.target.value.replace(/\D/g, '') })} {...aria('year')} />{err('year')}</label>
              <label className="field" htmlFor="car-plate"><span className="field-label">{t('Plate')} <small>{t('(only staff see it)')}</small></span>
                <input id="car-plate" className="input" dir="ltr" autoComplete="off" placeholder="12-A 4401" value={c.plate} onChange={set('plate')} /></label>
            </div>
          </section>

          <section {...sec('price')}>
            <h2>{t('Price')}</h2>
            <Pick label={t('Rental type')} name="by" value={c.by} onChange={(by) => put({ by, monthIn: c.monthIn, pricePerDay: c.pricePerDay })} options={[['day', t('By the day')], ['month', t('By the month')]]} />
            <div className={s.three}>
              {month && (
                <>
                  <Money id="monthIn" label={t('A month, inside the city')} value={c.monthIn} onChange={set('monthIn')} {...aria('monthIn')}>{err('monthIn')}</Money>
                  <Money id="monthOut" label={t('A month, outside the city')} placeholder={c.monthIn || ''} value={c.monthOut} onChange={set('monthOut')} />
                </>
              )}
              <Money id="pricePerDay" label={month ? t('Each extra day after the month') : t('Price per day')} value={c.pricePerDay} onChange={set('pricePerDay')} {...aria('pricePerDay')}>{err('pricePerDay')}</Money>
            </div>
          </section>

          <section {...sec('type')}>
            <h2>{t('Type')}</h2>
            <Pick label={t('Type')} hideLabel name="type" value={c.type} onChange={(type) => put({ type })} options={TYPES.map((x) => [x, t(x)])} />
          </section>

          <section {...sec('facts')}>
            <h2>{t('Specs on the card')}</h2>
            <div className={s.two}>
              <div className="field"><span className="field-label">{t('Seats')}</span><span><Stepper value={+c.seats} min={2} max={20} onChange={(seats) => put({ seats })} /></span></div>
              <label className="field" htmlFor="car-power"><span className="field-label">{t('Power (hp)')}</span>
                <input id="car-power" className="input" inputMode="numeric" autoComplete="off" placeholder="203" value={c.power} onChange={(e) => put({ power: e.target.value.replace(/\D/g, '') })} /></label>
            </div>
            <Pick label={t('Fuel')} name="fuel" value={c.fuel} onChange={(fuel) => put({ fuel })} options={FUELS.map((x) => [x, t(x)])} />
            <Pick label={t('Gearbox')} name="gearbox" value={c.gearbox} onChange={(gearbox) => put({ gearbox })} options={GEARS.map((x) => [x, t(x)])} />
          </section>

          <section {...sec('page')}>
            <h2>{t('On the car’s own page')} <small>{t('(optional)')}</small></h2>
            <div className={s.two}>
              <label className="field" htmlFor="car-engine"><span className="field-label">{t('Engine')}</span>
                <input id="car-engine" className="input" autoComplete="off" placeholder="2.5L" value={c.engine} onChange={set('engine')} /></label>
              <label className="field" htmlFor="car-top"><span className="field-label">{t('Top speed (km/h)')}</span>
                <input id="car-top" className="input" inputMode="numeric" autoComplete="off" placeholder="210" value={c.topSpeed} onChange={(e) => put({ topSpeed: e.target.value.replace(/\D/g, '') })} /></label>
            </div>
            <div className="field" role="group" aria-label={t('Good for')}>
              <span className="field-label">{t('Good for')}</span>
              <div className={s.opts}>
                {OCCASION_TAGS.map((o) => { const on = c.occasions.includes(o); return <Chip key={o} tone="lime" selected={on} onClick={() => put({ occasions: on ? c.occasions.filter((x) => x !== o) : [...c.occasions, o] })}>{t(o)}</Chip> })}
              </div>
            </div>
            {initial?.canSpin !== false && (
              <label className={s.spin}>
                <Rotate3d aria-hidden="true" />
                <span><b>{t('360° photos')}</b><small>{spin ? t('{n} angles ready, in file-name order', { n: spin.length }) : initial?.spin?.length ? t('{n} angles now. Choose new ones to replace them.', { n: initial.spin.length }) : t('Walk around the car and take 24–36 photos at the same height, then choose them all.')}</small></span>
                <input type="file" accept={IMAGES} multiple className="sr-only" onChange={(e) => e.target.files.length && setSpin([...e.target.files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })))} />
              </label>
            )}
          </section>
        </div>

        <div className={s.bar}>
          <ErrorNote error={error} />
          {/* keys: without them "Keep editing" turns into the submit button while it is being tapped, and saves */}
          {leaving ? (
            <>
              <p>{t('Leave without saving your changes?')}</p>
              <Button size="md" variant="glass" onClick={onCancel}>{t('Leave')}</Button>
              <Button key="keep" size="md" onClick={() => setLeaving(false)}>{t('Keep editing')}</Button>
            </>
          ) : (
            <>
              {Object.keys(bad).length > 0 && <p className={s.bad}>{t('Fill in the parts marked in red.')}</p>}
              <Button size="md" variant="glass" onClick={() => (dirty ? setLeaving(true) : onCancel())} disabled={busy}>{t('Cancel')}</Button>
              <Button key="save" size="md" type="submit" loading={busy}>{initial ? t('Save changes') : t('Add to the menu')}</Button>
            </>
          )}
        </div>
      </form>
    </Page>
  )
}

function Pick({ label, hideLabel, name, value, onChange, options }) {
  return (
    <fieldset className={s.pick}>
      <legend className={hideLabel ? 'sr-only' : 'field-label'}>{label}</legend>
      <div className={s.opts}>
        {options.map(([v, l]) => (
          <label key={v} className={s.opt}>
            <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
            <span>{l}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Money({ id, label, value, onChange, children, ...rest }) {
  return (
    <label className="field" htmlFor={`car-${id}`}>
      <span className="field-label">{label}</span>
      <span className={s.money}><i aria-hidden="true">$</i><input id={`car-${id}`} className="input" inputMode="decimal" autoComplete="off" dir="ltr" value={value} onChange={(e) => onChange({ target: { value: e.target.value.replace(/[^\d.]/g, '') } })} {...rest} /></span>
      {children}
    </label>
  )
}
