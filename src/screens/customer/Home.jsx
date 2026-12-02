import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, CalendarDays, ChevronRight, Clock, Flame, LocateFixed, MapPin, Moon, Sun } from 'lucide-react'
import { resolved, setTheme } from '../../lib/theme'
import { BrandLogo, CarCard, Chip, IconButton } from '../../components'
import { Empty, ErrorNote, Loading, Screen, SectionHead } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { OFFICE } from '../../lib/config'
import { OCCASIONS, PathIcon } from '../../lib/occasions'
import { useApp, useLoad } from '../../state/App'
import { ymd } from '../booking/shared'
import HomeMap from './HomeMap'
import s from './Home.module.css'
import { asset } from '../../lib/asset'
import { unseenReminder } from '../../lib/reminders'
import PushCard from '../../components/PushCard'

const TYPES = ['SUV', 'Sedan', 'Luxury', 'Van']
const MARQUEE = ['BMW', 'MERCEDES', 'TOYOTA', 'NISSAN', 'RANGE ROVER', 'BYD'] // sliding logos under "Available cars"
const tomorrowAt10 = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d }

export default function Home() {
  const { t, dayTime } = useI18n()
  const nav = useNavigate()
  const { user, profile, saved, toggleSaved, draft, setDraft } = useApp()
  const [type, setType] = useState('All')
  const [sort, setSort] = useState('rec')
  const [fuel, setFuel] = useState('All')
  const [dark, setDark] = useState(resolved() === 'dark')
  // quiet refresh: a car rented out at the office gets its sticker here too
  const cars = useLoad(() => api.listCars(), [], 60e3)
  const mine = useLoad(() => (user ? api.myBookings() : []), [user?.id])
  const notices = useLoad(() => (user ? api.myNotices() : []), [user?.id])
  const newNote = unseenReminder(mine.data || []) || (notices.data || []).some((n) => !n.read_at)
  const promos = useLoad(() => api.listPromos(), [])
  const active = (mine.data || []).find((b) => b.status === 'active')
  const all = cars.data || []
  const first = profile?.fullName?.split(' ')[0]

  // pick-up card: where + when, kept in the booking draft so the dates screen starts from it
  const when = draft.startDate ? new Date(`${draft.startDate}T${draft.pickupTime || '10:00'}`) : tomorrowAt10()
  const delivery = !!draft.delivery
  const local = `${ymd(when)}T${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`

  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning, {name}' : hour < 18 ? 'Good afternoon, {name}' : 'Good evening, {name}'

  const types = ['All', ...TYPES.filter((x) => all.some((c) => c.type === x))]
  const fuels = ['All', ...new Set(all.map((c) => c.fuel).filter(Boolean))]
  const popular = useMemo(() => new Set([...all].sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.pricePerDay - a.pricePerDay).slice(0, 3).map((c) => c.id)), [all])
  const list = all
    .filter((c) => (type === 'All' || c.type === type) && (fuel === 'All' || c.fuel === fuel))
    .sort((a, b) => (sort === 'low' ? a.pricePerDay - b.pricePerDay : (popular.has(b.id) - popular.has(a.id)) || (b.rating || 0) - (a.rating || 0) || b.pricePerDay - a.pricePerDay))
  const offer = (promos.data || [])[0]
  const offerCar = all.find((c) => c.type === 'Luxury' && c.photos?.length) || all.find((c) => c.photos?.length)

  function pickWhen(v) {
    if (!v) return
    const [d, tm] = v.split('T')
    setDraft({ startDate: d, pickupTime: tm, endDate: null })
  }

  return (
    <Screen nav wide glow="none" className={s.home}>
      <HomeMap available={cars.data ? all.filter((c) => !c.back).length : null} />

      <header className={s.top}>
        <div className="grow">
          <p className={s.hello}>{first ? t(hello, { name: first }) : t(hello, { name: '' }).replace(/[,،]\s*$/, '')}</p>
          <h1 className={s.title}>{t('Find your next drive')}</h1>
        </div>
        <IconButton label={dark ? t('Light mode') : t('Dark mode')} icon={dark ? <Sun /> : <Moon />} onClick={() => { setTheme(dark ? 'light' : 'dark'); setDark(!dark) }} />
        <span className={s.bellWrap}>
          <IconButton label={newNote ? t('Notifications (new)') : t('Notifications')} icon={<Bell />} to={user ? '/notifications' : '/login'} />
          {newNote && <i className={s.bellDot} aria-hidden="true" />}
        </span>
        <Link to={user ? '/profile' : '/login'} className={s.avatar} aria-label={user ? t('Profile') : t('Sign in')}>{(first || '?')[0].toUpperCase()}</Link>
      </header>
      <IconButton className={s.locate} label={t('Locate office')} icon={<LocateFixed />} onClick={() => window.open(OFFICE.maps, '_blank')} />

      <section className={s.pickup} aria-label={t('Pick-up')}>
        <label className={s.prow}>
          <span className={s.pico}><MapPin /></span>
          <span className="grow"><small>{t('Pick-up location')}</small><b>{delivery ? t('Deliver to me') : t('SRM CARS office')}</b></span>
          <select className={s.cover} value={delivery ? 'd' : 'o'} onChange={(e) => setDraft({ delivery: e.target.value === 'd' })} aria-label={t('Pick-up location')}>
            <option value="o">{t('SRM CARS office')}</option>
            <option value="d">{t('Deliver to me')}</option>
          </select>
        </label>
        <hr className={s.sep} />
        <label className={s.prow}>
          <span className={s.pico}><CalendarDays /></span>
          <span className="grow"><small>{t('Pick-up date & time')}</small><b>{dayTime(when)}</b></span>
          <input className={s.cover} type="datetime-local" value={local} min={`${ymd(new Date())}T00:00`} step="1800" onChange={(e) => pickWhen(e.target.value)} aria-label={t('Pick-up date & time')} />
        </label>
        <button type="button" className={s.pgo} aria-label={t('Search cars')} onClick={() => { if (!draft.startDate) pickWhen(local); nav('/search') }}><ArrowRight className="flip-rtl" /></button>
      </section>

      {active && (
        <Link to="/notifications" className={s.returnBanner}>
          <Clock aria-hidden="true" />
          <span className="grow">
            <b>{t('Return {car} by {time}', { car: active.car?.model || '', time: dayTime(active.endsAt) })}</b>
            <small>{t('Need more days? Tap to extend.')}</small>
          </span>
          <ChevronRight className="flip-rtl" aria-hidden="true" />
        </Link>
      )}

      <div className={`${s.types} hscroll`}>
        {types.map((x) => {
          const pic = x === 'All' ? null : all.find((c) => c.type === x && c.photos?.length)?.photos[0]
          return (
            <button key={x} type="button" aria-pressed={type === x} className={`${s.type}${type === x ? ' ' + s.typeOn : ''}`} onClick={() => setType(x)}>
              {pic ? <img src={asset(pic.replace(/\.webp$/, '-sm.webp'))} alt="" loading="lazy" /> : <span className={s.typeAll}>▦</span>}
              <b>{t(x === 'All' ? 'All cars' : x)}</b>
              <small>{t('{n} cars', { n: x === 'All' ? all.length : all.filter((c) => c.type === x).length })}</small>
            </button>
          )
        })}
      </div>

      {offer && offerCar && (
        <Link to={`/cars/${offerCar.id}`} className={`${s.offer} dark-zone`}>
          <img src={asset('/occasions/offer.webp')} alt="" loading="lazy" />
          <span className={s.offerTag}>{t('SPECIAL OFFER')}</span>
          <span className={s.limited}>{t('Limited time')}</span>
          <b>{t('Drive more for less')}</b>
          <small>{t(offer.title)} · {t('Use code {code} when you book', { code: offer.code })}</small>
          <span className={s.offerGo} aria-hidden="true"><ArrowRight className="flip-rtl" /></span>
        </Link>
      )}

      {(mine.data || []).some((b) => ['active', 'confirmed', 'pending'].includes(b.status)) && <PushCard compact />}

      <SectionHead title={t('Rent for')} action={<Link to="/occasions">{t('See all')}</Link>} />
      <div className={`hscroll ${s.occRow}`} style={{ marginTop: -6 }}>
        {OCCASIONS.map((o) => (
          <Link key={o.key} className={`${s.occ} dark-zone`} to={o.packages ? `/occasions/${o.key}` : `/search?occasion=${encodeURIComponent(o.tag)}`}>
            <img src={o.img} alt="" loading="lazy" />
            <span className={s.occIco}><PathIcon d={o.d} size={20} /></span>
            {o.from ? <span className={s.occFrom}>{t('from {p}', { p: '$' + o.from })}</span> : null}
            <span className={s.occText}><b>{t(o.label)}</b>{o.line ? <small>{t(o.line)}</small> : null}</span>
            <span className={s.occGo} aria-hidden="true"><ArrowRight className="flip-rtl" /></span>
          </Link>
        ))}
      </div>

      <SectionHead title={t('Available cars')} action={<Link to="/search">{t('See all')}</Link>} />
      <div className={s.logos} role="img" aria-label={MARQUEE.join(', ')}>
        <div className={s.logosTrack}>
          {[...MARQUEE, ...MARQUEE].map((b, i) => (
            <span key={i} className={s.logoTile}><BrandLogo brand={b} size={30} /></span>
          ))}
        </div>
      </div>
      <div className="row" role="group" aria-label={t('Sort')} style={{ marginTop: -6, flexWrap: 'wrap' }}>
        <Chip tone="lime" selected={sort === 'rec'} icon={<Flame />} onClick={() => setSort('rec')}>{t('Recommended')}</Chip>
        <Chip tone="lime" selected={sort === 'low'} onClick={() => setSort('low')}>{t('Price: low to high')}</Chip>
        <Chip tone="lime" selected={fuel !== 'All'} onClick={() => setFuel(fuels[(fuels.indexOf(fuel) + 1) % fuels.length])}>
          {fuel === 'All' ? t('Fuel type') : t(fuel)} ▾
        </Chip>
      </div>
      <ErrorNote error={cars.error} onRetry={cars.reload} />
      {cars.loading && !cars.data ? <Loading rows={1} height={280} /> : list.length ? (
        <div className="stack grid-cards" style={{ gap: 16 }}>
          {list.map((c) => (
            <CarCard
              key={c.id}
              car={c}
              to={`/cars/${c.id}`}
              saved={saved.includes(c.id)}
              onToggleSave={user ? () => toggleSaved(c.id) : () => nav('/login')}
              rentedUntil={c.back}
            />
          ))}
        </div>
      ) : <Empty title={t('No cars here yet')} text={t('Try another brand.')} />}
    </Screen>
  )
}

export function carSub(c, t) {
  return [c.year, t(c.gearbox), t('{n} seats', { n: c.seats })].filter(Boolean).join(' · ')
}
