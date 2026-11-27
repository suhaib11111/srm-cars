import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, GoogleIcon } from '../../components'
import { Screen, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import s from './Auth.module.css'

export default function Login() {
  const { t } = useI18n()
  const nav = useNavigate()
  const from = useLocation().state?.from
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [gBusy, setGBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  async function send(e) {
    e.preventDefault()
    if (!valid) { setError(t('Enter a valid email, like name@gmail.com.')); return }
    setBusy(true); setError('')
    try {
      await api.sendEmailCode(email.trim())
      nav('/verify', { state: { email: email.trim(), from } })
    } catch (err) {
      setError(t(err.message || 'Could not send the code. Try again.'))
    } finally { setBusy(false) }
  }

  // Coming back from Google with the browser's Back button: stop the spinner
  useEffect(() => {
    const shown = (e) => { if (e.persisted) setGBusy(false) }
    window.addEventListener('pageshow', shown)
    return () => window.removeEventListener('pageshow', shown)
  }, [])

  async function google() {
    setError(''); setGBusy(true)
    try {
      const r = await api.signInWithGoogle(from || '/home')
      // Real sign-in: stay here with the spinner while the browser goes to Google; it comes back signed in
      if (r === 'redirect') return
      nav(from || '/home', { replace: true }) // demo: signed in right away
    } catch (err) {
      setGBusy(false)
      setError(t(err.message || 'Google sign-in did not work. Try email instead.'))
    }
  }

  return (
    <Screen glow="bottom" className={s.auth}>
      <TopBar back="/" />
      <h1>{t('Welcome to SRM CARS')}</h1>
      <p>{t("Enter your email. We'll send you a 6-digit code.")}</p>
      <form className="stack" onSubmit={send} noValidate>
        <label className="sr-only" htmlFor="email">{t('Email')}</label>
        <input
          id="email" className="input" type="email" inputMode="email" autoComplete="email" placeholder="name@gmail.com"
          value={email} onChange={(e) => { setEmail(e.target.value); setError('') }} dir="ltr"
        />
        {error && <p className={s.error} role="alert">{error}</p>}
        <Button type="submit" full loading={busy}>{t('Send code')}</Button>
      </form>
      <div className={s.or}>{t('OR')}</div>
      <Button variant="glass" full icon={<GoogleIcon />} onClick={google} loading={gBusy} disabled={busy}>{t('Continue with Google')}</Button>
      <p className={s.terms}>{t('By continuing you agree to our Terms & Privacy Policy.')}</p>
    </Screen>
  )
}
