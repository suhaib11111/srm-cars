// Staff page → Calendar: a month with the cars' photos on the day they were rented and the day they come back,
// and below / beside it every car on the day you tap.
import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, Car, ChevronLeft, ChevronRight, KeyRound, Undo2 } from 'lucide-react'
import { CarSilhouette } from '../../components'
import { Empty, ErrorNote, Loading, Segmented, StatusPill } from '../../components/ui'
import { useI18n } from '../../i18n/I18n'
import { imgProps } from '../../lib/brands'
import { rentalDays } from '../../lib/pricing'
import { ymd } from '../booking/shared'
import { Page, useAdminData } from './Admin'
import s from './Calendar.module.css'

const SHOWN = 3 // cars inside one day box; the rest is "+2"
const noon = (key) => new Date(key + 'T12:00')
const weekend = (key) => [5, 6].includes(noon(key).getDay()) // Friday and Saturday

/** For each day of the month: the cars that are out (booked requests not counted until the office confirms them) */
function carsOutByDay(rentals, keys) {
  const map = Object.fromEntries(keys.map((k) => [k, new Set()]))
  for (const r of rentals) {
    if (r.b.status === 'pending') continue
    const a = r.out, e = ymd(r.until)
    for (const k of keys) if (k >= a && k <= e) map[k].add(r.b.carId)
  }
  return map
}

/** One rental with the days the calendar needs. A car that is late stays out until it is really back. */
function rentalOf(b, cars, now) {
  const done = b.status === 'completed'
  const from = new Date(b.handedOverAt || b.startsAt)
  const back = new Date((done && b.returnedAt) || b.endsAt)
  const late = b.status === 'active' && back < now
  return { b, from, back, late, until: late ? now : back, out: ymd(from), ret: ymd(back), car: cars.find((c) => c.id === b.carId) || b.car || {} }
}

function Photo({ car, className, sizes = '120px' }) {
  const src = car.photos?.[0]
  return <span className={className}>{src ? <img {...imgProps(src, sizes)} alt="" loading="lazy" /> : <CarSilhouette />}</span>
}

export default function AdminCalendar() {
  const { t, fmt, monthYear, day, to } = useI18n()
  const { bookings, cars, all, everyCar, fleet, reload } = useAdminData()
  const today = ymd(new Date())
  const [sel, setSel] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7)) // "2026-12"
  const [tab, setTab] = useState('out')
  const [picked, setPicked] = useState(null) // the rental whose days are coloured in the month
  const [view, setView] = useState('month') // 'month' | 'timeline'

  const rentals = useMemo(() => {
    const now = new Date()
    return all.filter((b) => b.status !== 'cancelled').map((b) => rentalOf(b, everyCar, now))
  }, [all, everyCar])
  const events = useMemo(() => {
    const map = {}
    const add = (key, e) => { (map[key] ||= []).push(e) }
    for (const r of rentals) {
      add(r.ret, { r, kind: r.late ? 'late' : 'ret' })
      add(r.out, { r, kind: 'out' })
    }
    const order = ['late', 'ret', 'out']
    Object.values(map).forEach((l) => l.sort((a, z) => order.indexOf(a.kind) - order.indexOf(z.kind)))
    return map
  }, [rentals])

  // the month
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => ymd(new Date(y, m - 1, i + 1)))]
  const weekdays = Array.from({ length: 7 }, (_, i) => ['short', 'narrow'].map((weekday) => fmt(new Date(2026, 10, 1 + i), { weekday }))) // 1 Nov 2026 is a Sunday
  const keys = cells.filter(Boolean)
  const busy = useMemo(() => carsOutByDay(rentals, keys), [rentals, month]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = (n) => setMonth(ymd(new Date(y, m - 1 + n, 1)).slice(0, 7))
  const show = (key) => { setSel(key); setMonth(key.slice(0, 7)) }
  const span = rentals.find((r) => r.b.id === picked)

  // the tapped day
  const d0 = new Date(sel + 'T00:00'), d1 = new Date(d0)
  d1.setDate(d1.getDate() + 1)
  const rank = (r) => (r.late ? 0 : r.ret === sel ? 1 : r.out === sel ? 2 : 3)
  const out = rentals
    .filter((r) => (r.from < d1 && r.until >= d0) || r.out === sel || r.ret === sel)
    .sort((a, z) => (z.b.id === picked) - (a.b.id === picked) || rank(a) - rank(z) || a.back - z.back)
  // a car that already came back today is free again
  const taken = new Set(out.filter((r) => !(sel === today && r.b.status === 'completed')).map((r) => r.b.carId))
  const garage = fleet.filter((c) => c.status === 'maintenance')
  const free = fleet.filter((c) => c.status !== 'maintenance' && !taken.has(c.id))
  const idle = tab === 'free' ? free : garage
  const label = { out: t('Rented'), ret: t('Return'), late: t('Late') }
  const kpis = [
    ['plain', Car, t('Cars out now'), rentals.filter((r) => r.b.status === 'active').length],
    ['out', KeyRound, t('Going out today'), rentals.filter((r) => r.out === today && r.b.status !== 'completed').length],
    ['ret', Undo2, t('Coming back today'), rentals.filter((r) => r.ret === today && !r.late).length],
    ['late', AlertTriangle, t('Late'), rentals.filter((r) => r.late).length],
  ]

  return (
    <Page title={t('Fleet calendar')} sub={t('See when each car was rented and when it comes back')}>
      <ErrorNote error={bookings.error || cars.error} onRetry={reload} />
      {(bookings.loading && !bookings.data) || (cars.loading && !cars.data) ? <Loading rows={2} height={260} /> : (
        <>
        <div className={s.kpis}>
          {kpis.map(([k, Icon, l, v]) => (
            <button key={l} type="button" className={`${s.kpi} ${s[k]}${k === 'late' && v ? ' ' + s.kpiAlert : ''}`} onClick={() => { show(today); setTab('out') }}>
              <i><Icon aria-hidden="true" /></i><span><b>{v}</b><small>{l}</small></span>
            </button>
          ))}
        </div>
        <div className={`${s.cols}${view === 'timeline' ? ' ' + s.colsWide : ''}`}>
          <section className={s.month} aria-label={monthYear(first)}>
            <header className={s.bar}>
              <h2 aria-live="polite">{monthYear(first)}</h2>
              <div className={s.view}>
                <Segmented label={t('Show')} value={view} onChange={setView} options={[{ value: 'month', label: t('Month') }, { value: 'timeline', label: t('Timeline') }]} />
              </div>
              <button type="button" className={s.today} onClick={() => show(today)}>{t('Today')}</button>
              <button type="button" className={s.arrow} aria-label={t('Previous month')} onClick={() => move(-1)}><ChevronLeft className="flip-rtl" /></button>
              <button type="button" className={s.arrow} aria-label={t('Next month')} onClick={() => move(1)}><ChevronRight className="flip-rtl" /></button>
            </header>
            {view === 'month' ? (
              <ul className={s.legend}>
                <li className={s.out}><i><KeyRound /></i>{t('Rented day')}</li>
                <li className={s.ret}><i><Undo2 /></i>{t('Return day')}</li>
                <li className={s.late}><i><Undo2 /></i>{t('Late')}</li>
              </ul>
            ) : (
              <ul className={s.legend}>
                <li className={s.lgOut}><i />{t('Rented')}</li>
                <li className={s.lgSoon}><i />{t('Booked')}</li>
                <li className={s.lgLate}><i />{t('Late')}</li>
                <li className={s.lgDone}><i />{t('Returned')}</li>
              </ul>
            )}
            {view === 'timeline' ? (
              <Timeline y={y} m={m} fleet={fleet} rentals={rentals} busy={busy} today={today} sel={sel} picked={picked}
                onDay={(key) => { setSel(key); setTab('out') }}
                onBar={(r, key) => { setPicked(r.b.id); setSel(key); setTab('out') }} />
            ) : (
            <div className={s.grid}>
              {weekdays.map(([w, letter]) => <span key={w} className={s.wd} aria-hidden="true"><i>{letter}</i><b>{w}</b></span>)}
              {cells.map((key, i) => {
                if (!key) return <span key={'e' + i} />
                const list = events[key] || []
                const inside = span && key >= span.out && key <= ymd(span.until)
                const nOut = busy[key]?.size || 0
                return (
                  <button
                    key={key} type="button" aria-pressed={sel === key} aria-current={key === today ? 'date' : undefined}
                    aria-label={[day(noon(key)), ...list.map((e) => `${label[e.kind]}: ${e.r.car.model || e.r.car.name || ''}`), t('{a} of {b} cars out', { a: nOut, b: fleet.length })].join(', ')}
                    title={t('{a} of {b} cars out', { a: nOut, b: fleet.length })}
                    className={`${s.day}${sel === key ? ' ' + s.sel : ''}${key === today ? ' ' + s.now : ''}${inside ? ' ' + s.inside : ''}${weekend(key) ? ' ' + s.wknd : ''}`}
                    onClick={() => { setSel(key); setTab('out') }}
                  >
                    <b>{+key.slice(8)}</b>
                    {list.slice(0, SHOWN).map((e) => (
                      <span key={e.kind + e.r.b.id} className={`${s.chip} ${s[e.kind]}`}>
                        <Photo car={e.r.car} className={s.mini} sizes="60px" />
                        <em>{label[e.kind]}</em>
                      </span>
                    ))}
                    {list.length > SHOWN && <small>+{list.length - SHOWN}</small>}
                    <span className={s.occ} aria-hidden="true"><i style={{ width: `${fleet.length ? Math.round((nOut / fleet.length) * 100) : 0}%` }} /></span>
                  </button>
                )
              })}
            </div>
            )}
          </section>

          <section className={s.side} aria-label={day(noon(sel))}>
            <h2>{day(noon(sel))}{sel === today && <span>{t('Today')}</span>}</h2>
            <Segmented label={t('Show')} value={tab} onChange={setTab} options={[
              { value: 'out', label: t('Rented'), badge: out.length || null },
              { value: 'free', label: t('Available'), badge: free.length || null },
              { value: 'garage', label: t('Garage'), badge: garage.length || null },
            ]} />
            {tab === 'out' ? (out.length ? (
              <div className={s.list}>
                {out.map((r) => <Rental key={r.b.id} r={r} on={picked === r.b.id} onPick={() => setPicked(picked === r.b.id ? null : r.b.id)} onDay={(key) => { setPicked(r.b.id); show(key) }} />)}
              </div>
            ) : <Empty title={t('No cars rented on this day')} />) : idle.length ? (
              <div className={s.list}>
                {idle.map((c) => (
                  <div key={c.id} className={s.idle}>
                    <Photo car={c} className={s.pic} />
                    <span className={s.name}><b>{c.name}</b>{c.plate && <span className={s.plate}>{c.plate}</span>}<small>{tab === 'free' ? t('Available all day') : t('In the garage')}</small></span>
                  </div>
                ))}
              </div>
            ) : <Empty title={t('No cars here')} />}
          </section>
        </div>
        </>
      )}
    </Page>
  )
}

/** A rented car: photo, customer, and its two days. Tap the car to colour its days; tap a day to go there. */
function Rental({ r, on, onPick, onDay }) {
  const { t, day, time } = useI18n()
  const { b, car } = r
  return (
    <article className={`${s.rental}${on ? ' ' + s.on : ''}`}>
      <button type="button" className={s.car} aria-pressed={on} onClick={onPick}>
        <Photo car={car} className={s.pic} />
        <span className={s.name}>
          <b>{car.name}</b>
          {car.plate && <span className={s.plate}>{car.plate}</span>}
          <small>{b.customer?.name || t('Customer')}</small>
        </span>
        {r.late ? <span className={s.lateTag}>{t('Late')}</span> : <StatusPill status={b.status === 'active' ? 'rented' : b.status} />}
      </button>
      <div className={s.dates}>
        <button type="button" className={s.out} onClick={() => onDay(r.out)}><small><KeyRound aria-hidden="true" />{t('Rented day')}</small><b>{day(r.from)}</b><span>{time(r.from)}</span></button>
        <span className={s.len}><ArrowRight className="flip-rtl" aria-hidden="true" />{t('{n} days', { n: rentalDays(r.from, r.back) })}</span>
        <button type="button" className={r.late ? s.late : s.ret} onClick={() => onDay(r.ret)}><small><Undo2 aria-hidden="true" />{t('Return day')}</small><b>{day(r.back)}</b><span>{time(r.back)}</span></button>
      </div>
    </article>
  )
}

/** One line per car: a bar from the rented day to the return day. Tap a bar to see that rental; tap a day to see that day. */
function Timeline({ y, m, fleet, rentals, busy, today, sel, picked, onBar, onDay }) {
  const { t, fmt, day, to } = useI18n()
  const n = new Date(y, m, 0).getDate()
  const keys = Array.from({ length: n }, (_, i) => ymd(new Date(y, m - 1, i + 1)))
  const first = keys[0], last = keys[n - 1]
  const kind = (r) => (r.late ? 'late' : r.b.status === 'completed' ? 'done' : r.b.status === 'active' ? 'out' : 'soon')
  const rows = fleet.map((car) => {
    const lanes = [] // a second line when two rentals of the same car share days
    const placed = rentals
      .filter((r) => r.b.carId === car.id && r.out <= last && ymd(r.until) >= first)
      .sort((a, z) => a.from - z.from)
      .map((r) => {
        const a = r.out < first ? first : r.out, e = ymd(r.until) > last ? last : ymd(r.until)
        let lane = lanes.findIndex((end) => end < a)
        if (lane < 0) { lane = lanes.length; lanes.push(e) } else lanes[lane] = e
        return { r, a, e, lane }
      })
    return { car, placed, lanes: Math.max(1, lanes.length) }
  })
  const cols = (k) => `${k === today ? s.tlToday : ''}${k === sel ? ' ' + s.tlSel : ''}${weekend(k) ? ' ' + s.tlWknd : ''}`
  const daysOf = (id) => keys.filter((k) => busy[k]?.has(id)).length
  return (
    <div className={s.tlWrap}>
      <div className={s.tl} style={{ '--n': n }}>
        <div className={s.tlHead}>
          <span className={s.tlCorner}>{t('Car')}</span>
          <div className={s.tlDays}>
            {keys.map((k) => (
              <button key={k} type="button" className={cols(k)} aria-pressed={sel === k} aria-label={day(noon(k))} onClick={() => onDay(k)}>
                <small>{fmt(noon(k), { weekday: 'narrow' })}</small><b>{+k.slice(8)}</b>
              </button>
            ))}
          </div>
        </div>
        {rows.map(({ car, placed, lanes }) => (
          <div key={car.id} className={s.tlRow}>
            <div className={s.tlCar}>
              <Photo car={car} className={s.tlPic} sizes="80px" />
              <span>
                <b>{car.model || car.name}</b>
                {car.plate && <small dir="ltr">{car.plate}</small>}
                <em className={s.tlUse} title={t('This month')}><span aria-hidden="true"><i style={{ width: `${Math.round((daysOf(car.id) / n) * 100)}%` }} /></span>{t('{n} days', { n: daysOf(car.id) })}</em>
              </span>
            </div>
            <div className={s.tlTrack} style={{ '--lanes': lanes }}>
              {keys.map((k, i) => <i key={k} className={cols(k)} style={{ gridColumn: i + 1 }} />)}
              {car.status === 'maintenance' && !placed.length && <span className={s.tlGarage}>{t('In the garage')}</span>}
              {placed.map(({ r, a, e, lane }) => (
                <button
                  key={r.b.id} type="button"
                  className={`${s.tlBar} ${s['tl_' + kind(r)]}${r.out < first ? ' ' + s.cutStart : ''}${ymd(r.until) > last ? ' ' + s.cutEnd : ''}${picked === r.b.id ? ' ' + s.tlOn : ''}`}
                  style={{ gridColumn: `${+a.slice(8)} / ${+e.slice(8) + 1}`, gridRow: lane + 2 }}
                  title={`${r.b.customer?.name || ''} · ${day(r.from)} ${to} ${day(r.back)}`}
                  aria-label={`${car.model || car.name}: ${r.b.customer?.name || ''}, ${day(r.from)} ${to} ${day(r.back)}`}
                  onClick={() => onBar(r, a)}
                >
                  <span>{r.b.customer?.name || t('Customer')}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className={`${s.tlRow} ${s.tlFoot}`}>
          <div className={s.tlCar}><b>{t('Rented out')}</b></div>
          <div className={s.tlDays}>
            {keys.map((k) => <span key={k} className={cols(k)} title={t('{a} of {b} cars out', { a: busy[k]?.size || 0, b: fleet.length })}>{busy[k]?.size || 0}</span>)}
          </div>
        </div>
      </div>
    </div>
  )
}
