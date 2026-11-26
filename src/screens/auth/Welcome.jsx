import { Navigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { BrandMark, Button, CarSilhouette } from '../../components'
import { LanguageMenu } from '../../components/ui'
import { useI18n } from '../../i18n/I18n'
import { useApp } from '../../state/App'
import s from './Auth.module.css'

export default function Welcome() {
  const { t } = useI18n()
  const { user } = useApp()
  if (user) return <Navigate to="/home" replace />
  return (
    <main className={s.welcome}>
      <div className={s.welcomeTop}>
        <BrandMark />
        <LanguageMenu />
      </div>
      <div className={s.welcomeCar} aria-hidden="true"><CarSilhouette /></div>
      <div className={s.welcomeText}>
        <h1>{t('Rent a car in minutes.')}</h1>
        <p>{t('Verified cars, clear prices and pick-up anywhere in Erbil.')}</p>
      </div>
      <Button variant="dark" full to="/login" iconEnd={<ArrowRight />}>{t('Get started')}</Button>
    </main>
  )
}
