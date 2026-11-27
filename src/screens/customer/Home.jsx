import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Clock, MapPin, Search, SlidersHorizontal } from 'lucide-react'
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
  const [q, setQ] = useState('')
  const cars = useLoad(() => api.listCars(), [])
  const mine = useLoad(() => (user ? api.myBookings() : []), [user?.id])
  const active = (mine.data || []).find((b) => b.status === 'active')

  const brands = useMemo(() => ['ALL', ...new Set((cars.data || []).map((c) => c.brand))], [cars.data])
  const featured = (cars.data || []).filter((c) => brand === 'ALL' || c.brand === brand)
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
          <Link key={o.key} className={s.occ} to={o.packages ? `/occasions/${o.key}` : `/search?occasion=${encodeURIComponent(o.tag)}`}>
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

      <SectionHead title={t('Featured cars')} action={<Link to="/search">{t('See all')}</Link>} />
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
