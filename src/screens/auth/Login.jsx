import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, GoogleIcon } from '../../components'
import { Screen, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { toE164 } from '../../lib/config'
import s from './Auth.module.css'

/** Sign in with Google, or with a phone number + SMS code (shown once phone sign-in is switched on in Supabase) */
export default function Login() {
  const { t } = useI18n()
  const nav = useNavigate()
  const from = useLocation().state?.from
  const [phoneOn, setPhoneOn] = useState(false)
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [gBusy, setGBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { let alive = true; api.phoneLoginOn().then((on) => alive && setPhoneOn(on)); return () => { alive = false } }, [])

  async function send(e) {
    e.preventDefault()
    const number = toE164(phone)
    if (!number) { setError(t('Enter a mobile number, like 0750 123 4567.')); return }
    setBusy(true); setError('')
    try {
      await api.sendPhoneCode(number)
      nav('/verify', { state: { phone: number, from } })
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
      setError(t(err.message || 'Google sign-in did not work. Try again.'))
    }
  }

  return (
    <Screen glow="bottom" className={s.auth}>
      <TopBar back="/" />
      <h1>{t('Welcome to SRM CARS')}</h1>
      <p>{phoneOn ? t('Sign in with your phone number or Google.') : t('Sign in with your Google account.')}</p>
      <Button variant={phoneOn ? 'glass' : 'dark'} full icon={<GoogleIcon />} onClick={google} loading={gBusy} disabled={busy}>{t('Continue with Google')}</Button>
      {phoneOn && (
        <>
          <div className={s.or}>{t('OR')}</div>
          <form className="stack" onSubmit={send} noValidate>
            <label className="field-label" htmlFor="phone">{t('Phone number')}</label>
            <input
              id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0750 123 4567"
              value={phone} onChange={(e) => { setPhone(e.target.value); setError('') }} dir="ltr"
            />
            <Button type="submit" full loading={busy} disabled={gBusy}>{t('Send code by SMS')}</Button>
          </form>
        </>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
      <p className={s.terms}>{t('By continuing you agree to our Terms & Privacy Policy.')}</p>
    </Screen>
  )
}
