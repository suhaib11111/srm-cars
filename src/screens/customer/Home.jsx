import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronRight, Clock, MapPin, Search, SlidersHorizontal } from 'lucide-react'
import { CarCard, Chip } from '../../components'
import { Empty, ErrorNote, LanguageMenu, Loading, Screen, SectionHead } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { OCCASIONS, PathIcon } from '../../lib/occasions'
import { useApp, useLoad } from '../../state/App'
import s from './Home.module.css'

export default function Home() {
  const { t, dayTime } = useI18n()
  const nav = useNavigate()
  const { user, profile, saved, toggleSaved } = useApp()
  const [brand, setBrand] = useState('ALL')
  const [type, setType] = useState('All')
  const [sort, setSort] = useState('rec')
  const promos = useLoad(() => api.listPromos(), [])
  const [q, setQ] = useState('')
  const cars = useLoad(() => api.listCars(), [])
  const mine = useLoad(() => (user ? api.myBookings() : []), [user?.id])
  const active = (mine.data || []).find((b) => b.status === 'active')

  const brands = useMemo(() => ['ALL', ...new Set((cars.data || []).map((c) => c.brand))], [cars.data])
  const all = cars.data || []
  const types = ['All', ...['Luxury', 'SUV', 'Sedan', 'Van', 'Economy'].filter((x) => all.some((c) => c.type === x))]
  const featured = all.filter((c) => (brand === 'ALL' || c.brand === brand) && (type === 'All' || c.type === type))
    .sort((a, b) => (sort === 'low' ? a.pricePerDay - b.pricePerDay : sort === 'high' ? b.pricePerDay - a.pricePerDay : (b.rating || 0) - (a.rating || 0) || b.pricePerDay - a.pricePerDay))
  const offer = (promos.data || [])[0]
  const offerCar = all.find((c) => c.type === 'Luxury' && c.photos?.length) || all.find((c) => c.photos?.length)
  const first = profile?.fullName?.split(' ')[0]

  function search(e) {
    e.preventDefault()
    nav(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search')
  }

  return (
    <Screen nav glow="top">
      <header className={s.top}>
        <span className={s.city}><MapPin aria-hidden="true" />{t('ERBIL')}</span>
        <span className="grow" />
        <LanguageMenu />
        <Link to={user ? '/profile' : '/login'} className={s.avatar} aria-label={user ? t('Profile') : t('Sign in')}>
          {(first || '?')[0].toUpperCase()}
        </Link>
      </header>

      <div>
        <h1 className="title">{first ? t('Hi {name},', { name: first }) : t('Hi there,')}</h1>
        <p className="muted" style={{ marginTop: 4 }}>{t('Where are you driving today?')}</p>
      </div>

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

      <form className={s.search} onSubmit={search} role="search">
        <Search aria-hidden="true" />
        <label htmlFor="q" className="sr-only">{t('Search cars')}</label>
        <input id="q" placeholder={t('Search cars or brands…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <Link to="/search" className={s.filterBtn} aria-label={t('Filters and budget')}><SlidersHorizontal /></Link>
      </form>

      <SectionHead title={t('Rent for')} action={<Link to="/occasions">{t('See all')}</Link>} />
      <div className="hscroll" style={{ marginTop: -6 }}>
        {OCCASIONS.map((o) => (
          <Link key={o.key} className={`${s.occ} dark-zone`} to={o.packages ? `/occasions/${o.key}` : `/search?occasion=${encodeURIComponent(o.tag)}`}>
            <img src={o.img} alt="" loading="lazy" />
            <span className={s.occIco}><PathIcon d={o.d} size={18} /></span>
            <span className={s.occText}><b>{t(o.label)}</b>{o.from ? <small>{t('from {p}', { p: '$' + o.from })}</small> : null}</span>
          </Link>
        ))}
      </div>

      <div className="hscroll" style={{ marginTop: -4 }}>
        {brands.map((b) => (
          <Chip key={b} selected={brand === b} onClick={() => setBrand(b)}>{b === 'ALL' ? t('ALL') : b}</Chip>
        ))}
      </div>

      <div className={`${s.types} hscroll`} style={{ marginTop: -2 }}>
        {types.map((x) => {
          const pic = x === 'All' ? null : all.find((c) => c.type === x && c.photos?.length)?.photos[0]
          return (
            <button key={x} type="button" aria-pressed={type === x} className={`${s.type}${type === x ? ' ' + s.typeOn : ''}`} onClick={() => setType(x)}>
              {pic ? <img src={pic.replace(/\.webp$/, '-sm.webp')} alt="" loading="lazy" /> : <span className={s.typeAll}>▦</span>}
              <b>{t(x === 'All' ? 'All cars' : x)}</b>
              <small>{t('{n} cars', { n: x === 'All' ? all.length : all.filter((c) => c.type === x).length })}</small>
            </button>
          )
        })}
      </div>

      {offer && offerCar && (
        <Link to={`/cars/${offerCar.id}`} className={`${s.offer} dark-zone`}>
          <img src={offerCar.photos[0]} alt="" loading="lazy" />
          <span className={s.offerTag}>{t('SPECIAL OFFER')}</span>
          <b>{t(offer.title)}</b>
          <small>{t('Use code {code} when you book', { code: offer.code })}</small>
          <span className={s.offerGo} aria-hidden="true"><ArrowRight className="flip-rtl" /></span>
        </Link>
      )}

      <SectionHead title={t('Available cars')} action={<Link to="/search">{t('See all')}</Link>} />
      <div className="row" role="group" aria-label={t('Sort')} style={{ marginTop: -6, flexWrap: 'wrap' }}>
        {[['rec', 'Recommended'], ['low', 'Price: low to high'], ['high', 'Price: high to low']].map(([v, l]) => (
          <Chip key={v} tone="lime" selected={sort === v} onClick={() => setSort(v)}>{t(l)}</Chip>
        ))}
      </div>
      <ErrorNote error={cars.error} onRetry={cars.reload} />
      {cars.loading && !cars.data ? <Loading rows={2} height={262} /> : (
        <div className="stack" style={{ gap: 16 }}>
          {featured.map((c) => (
            <CarCard
              key={c.id}
              car={c}
              to={`/cars/${c.id}`}
              saved={saved.includes(c.id)}
              onToggleSave={user ? () => toggleSaved(c.id) : () => nav('/login')}
              rentedUntil={c.back}
            />
          ))}
          {!featured.length && <Empty title={t('No cars here yet')} text={t('Try another brand.')} />}
        </div>
      )}
    </Screen>
  )
}

export function carSub(c, t) {
  return [c.year, t(c.gearbox), t('{n} seats', { n: c.seats })].filter(Boolean).join(' · ')
}
