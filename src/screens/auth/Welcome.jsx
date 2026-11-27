import { asset } from '../../lib/asset'
import { useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { BrandMark, Button } from '../../components'
import { LanguageMenu } from '../../components/ui'
import { useI18n } from '../../i18n/I18n'
import { useApp } from '../../state/App'
import s from './Auth.module.css'

// Client photos, background removed. The front of each car runs off the right edge of the screen.
// side views run off the right edge; front views sit in the middle
const CARS = [
  { src: asset('/hero/bmw-m4.webp'), name: 'BMW M4', edge: true }, // front close-up, already cut at the right: fills the height, cut edge on the screen edge
  { src: asset('/hero/land-cruiser.webp'), name: 'Toyota Land Cruiser', side: false },
]

export default function Welcome() {
  const { t } = useI18n()
  const { user } = useApp()
  const [i, setI] = useState(0)
  const touch = useRef(null)

  useEffect(() => {
    const id = setInterval(() => { if (!document.hidden) setI((x) => (x + 1) % CARS.length) }, 3600)
    return () => clearInterval(id)
  }, [i])

  if (user) return <Navigate to="/home" replace />
  const go = (d) => setI((x) => (x + d + CARS.length) % CARS.length)

  return (
    <main className={`${s.welcome} dark-zone`}>
      <div className={s.welcomeTop}>
        <BrandMark height={50} />
        <LanguageMenu />
      </div>
      <div
        className={s.slider}
        aria-roledescription="carousel"
        aria-label={t('Our cars')}
        onPointerDown={(e) => { touch.current = e.clientX }}
        onPointerUp={(e) => { if (touch.current != null && Math.abs(e.clientX - touch.current) > 40) go(e.clientX < touch.current ? 1 : -1); touch.current = null }}
      >
        <span className={s.halo} aria-hidden="true" />
        {CARS.map((c, k) => (
          <img key={c.src} src={c.src} alt={k === i ? c.name : ''} aria-hidden={k !== i} draggable="false"
            className={`${s.slide}${c.edge ? ' ' + s.edge : c.side ? ' ' + s.side : ' ' + s.front}${k === i ? ' ' + s.on : ''}${k === (i - 1 + CARS.length) % CARS.length ? ' ' + s.prev : ''}`} />
        ))}
        <span className={s.shadow} aria-hidden="true" />
      </div>
      <div className={s.carName} aria-live="polite">
        <b>{CARS[i].name}</b>
        <span className={s.dots}>{CARS.map((c, k) => <button key={c.src} type="button" aria-label={c.name} aria-current={k === i} className={k === i ? s.dotOn : ''} onClick={() => setI(k)} />)}</span>
      </div>
      <div className={s.welcomeText}>
        <h1>{t('Rent a car in minutes.')}</h1>
        <p>{t('Verified cars, clear prices and pick-up anywhere in Erbil.')}</p>
      </div>
      <Button variant="dark" full to="/login" iconEnd={<ArrowRight />}>{t('Get started')}</Button>
    </main>
  )
}
