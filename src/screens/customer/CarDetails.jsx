import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, Clock, Fuel, Gauge, Heart, Share2, Users, CalendarDays } from 'lucide-react'
import { Button, IconButton } from '../../components'
import { BottomBar, CarImage, Empty, ErrorNote, Loading, Screen, Segmented, Stars, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { DEPOSIT } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import s from './CarDetails.module.css'

const ABOUT = {
  Sedan: 'Comfortable, fuel-saving sedan, great for city trips and airport pick-ups. Cleaned and checked before every rental.',
  SUV: 'Roomy SUV for families and mountain roads. Cleaned and checked before every rental.',
  Luxury: 'Premium car for weddings, business and special days. Washed and polished before every rental.',
  Van: 'Big van for groups, families and airport runs. Cleaned and checked before every rental.',
  Economy: 'Small, easy to park and very cheap on fuel. Cleaned and checked before every rental.',
}

export default function CarDetails() {
  const { id } = useParams()
  const nav = useNavigate()
  const { t, money, dayTime, fmt } = useI18n()
  const { user, saved, toggleSaved, setDraft, draft } = useApp()
  const car = useLoad(() => api.getCar(id), [id])
  const reviews = useLoad(() => api.carReviews(id), [id])
  const [tab, setTab] = useState('about')
  const [shot, setShot] = useState(0)
  const [copied, setCopied] = useState(false)
  const drag = useRef(null)

  if (car.loading && !car.data) return <Screen><TopBar title={t('Car details')} /><Loading rows={3} height={160} /></Screen>
  if (!car.data) return <Screen><TopBar title={t('Car details')} /><ErrorNote error={car.error || new Error('This car is not available.')} /></Screen>
  const c = car.data
  const photos = c.photos || []
  const isSaved = saved.includes(c.id)

  async function share() {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: c.name, text: `${c.name} · ${money(c.pricePerDay)}${t('/day')}`, url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800) }
    } catch { /* closed the share sheet */ }
  }

  // Drag sideways on the photo to turn through the pictures
  const onDown = (e) => { drag.current = { x: e.clientX, start: shot } }
  const onMove = (e) => {
    if (!drag.current || photos.length < 2) return
    const step = Math.round((e.clientX - drag.current.x) / 40)
    setShot(((drag.current.start - step) % photos.length + photos.length) % photos.length)
  }
  const onUp = () => { drag.current = null }

  function book() {
    // A different car starts a fresh booking, but keeps the occasion picked on the occasions screen
    if (draft.carId !== c.id) {
      const keep = { occasion: draft.occasion, details: draft.details }
      setDraft(null)
      setDraft({ ...keep, carId: c.id, occasion: keep.occasion || c.occasions[0] || 'Self-drive' })
    }
    nav(user ? `/book/${c.id}/dates` : '/login', { state: { from: `/book/${c.id}/dates` } })
  }

  const specs = [
    { icon: Gauge, v: c.gearbox === 'Automatic' ? t('Auto') : t('Manual'), l: t('Gearbox') },
    { icon: Users, v: c.seats, l: t('Seats') },
    { icon: Fuel, v: t(c.fuel || 'Petrol'), l: t('Fuel') },
    { icon: CalendarDays, v: c.year || '—', l: t('Model') },
  ]

  return (
    <Screen bar glow="none">
      <TopBar
        title={t('Car details')}
        right={<>
          <IconButton label={copied ? t('Link copied') : t('Share')} icon={copied ? <Check /> : <Share2 />} onClick={share} />
          <IconButton label={isSaved ? t('Remove from saved') : t('Save car')} icon={<Heart fill={isSaved ? 'currentColor' : 'none'} />} active={isSaved} onClick={user ? () => toggleSaved(c.id) : () => nav('/login')} />
        </>}
      />

      <div
        className={s.stage}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={onUp}
      >
        <span className={s.glow} aria-hidden="true" />
        {photos.length ? <img src={photos[shot]} alt={c.name} draggable="false" className={s.mainPhoto} /> : <CarImage car={c} className={s.placeholder} />}
      </div>
      {photos.length > 1 && <p className={s.hint}>{t('Drag the photo to turn the car')} · {shot + 1}/{photos.length}</p>}

      {photos.length > 1 && (
        <div className={s.thumbs}>
          {photos.slice(0, 4).map((p, i) => (
            <button key={p} type="button" className={`${s.thumb}${shot === i ? ' ' + s.thumbOn : ''}`} aria-label={t('Photo {n}', { n: i + 1 })} onClick={() => setShot(i)}>
              <img src={p} alt="" />
            </button>
          ))}
          {photos.length > 4 && <button type="button" className={s.more} onClick={() => setTab('gallery')}>+{photos.length - 4}</button>}
        </div>
      )}

      <div className="between">
        <span className={s.tag}>{t(c.type || 'Car')}</span>
        {c.rating ? <span className="row small"><Stars value={c.rating} /><span className="faint">({t('{n} trips', { n: c.reviewsCount })})</span></span> : <span className="small faint">{t('New car')}</span>}
      </div>
      <div style={{ marginTop: -6 }}><p className={s.brand}>{c.brand}</p><h1 className="title-md">{c.modelOnly || c.model} {c.year}</h1></div>
      {c.back && <p className={s.rented}><Clock aria-hidden="true" />{t('Rented now · back {time}. You can book it for later dates.', { time: dayTime(c.back) })}</p>}

      <Segmented
        label={t('Car information')}
        value={tab}
        onChange={setTab}
        options={[{ value: 'about', label: t('About') }, { value: 'gallery', label: t('Gallery') }, { value: 'reviews', label: t('Reviews') }]}
      />

      {tab === 'about' && (
        <>
          <div className={s.specs}>
            {specs.map(({ icon: Icon, v, l }) => (
              <div key={l}><Icon aria-hidden="true" /><b>{v}</b><small>{l}</small></div>
            ))}
          </div>
          <p className="muted" style={{ lineHeight: 1.55 }}>{t(ABOUT[c.type] || ABOUT.Sedan)}</p>
          <ul className={s.rules}>
            <li><Check aria-hidden="true" />{t('Minimum age 21')}</li>
            <li><Check aria-hidden="true" />{t('Valid driving licence + national ID')}</li>
            <li><Check aria-hidden="true" />{t('{d} deposit, returned at drop-off', { d: money(DEPOSIT) })}</li>
          </ul>
        </>
      )}

      {tab === 'gallery' && (photos.length
        ? <div className="grid-2">{photos.map((p) => <img key={p} src={p} alt="" className={s.galleryImg} loading="lazy" />)}</div>
        : <Empty title={t('Photos coming soon')} text={t('The office is adding real photos of this car.')} />)}

      {tab === 'reviews' && (
        reviews.loading ? <Loading rows={2} /> : reviews.data?.length ? (
          <div className="stack">
            {reviews.data.map((r) => (
              <article key={r.id} className="card">
                <div className="between"><b>{r.name}</b><Stars value={r.rating} /></div>
                {r.tags?.length > 0 && <p className="small lime-text" style={{ marginTop: 6 }}>{r.tags.map((x) => t(x)).join(' · ')}</p>}
                {r.comment && <p className="muted" style={{ marginTop: 6, lineHeight: 1.5 }}>{r.comment}</p>}
                {r.reply && <p className={s.reply}><b>SRM CARS:</b> {r.reply}</p>}
                <p className="tiny faint" style={{ marginTop: 8 }}>{fmt(r.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </article>
            ))}
          </div>
        ) : <Empty title={t('No reviews yet')} text={t('Reviews appear here after customers return the car. Each review is from a completed trip.')} />
      )}

      <BottomBar>
        <div className="price grow">
          <b>{money(c.pricePerDay)}</b> <span>{t('/day')}</span>
          <small>{t('Deposit {d} at pick-up', { d: money(DEPOSIT) })}</small>
        </div>
        <Button onClick={book}>{t('Book now')}</Button>
      </BottomBar>
    </Screen>
  )
}
