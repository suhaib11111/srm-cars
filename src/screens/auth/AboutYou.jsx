import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components'
import { Field, Screen } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { useApp } from '../../state/App'
import s from './Auth.module.css'

/** Asked once after the first sign-in: the office needs a name and a WhatsApp number. */
export default function AboutYou() {
  const { t } = useI18n()
  const nav = useNavigate()
  const next = useLocation().state?.next || '/home'
  const { profile, setProfile, user } = useApp()
  const [name, setName] = useState(profile?.fullName || '')
  const [phone, setPhone] = useState(profile?.phone || (user?.phone ? '+' + user.phone.replace(/^\+/, '') : '+964 '))
  const welcome = !profile?.fullName
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = name.trim().length > 1 && phone.replace(/\D/g, '').length >= 10

  async function save(e) {
    e.preventDefault()
    if (!ok) { setError(t('Add your name and a phone number with WhatsApp.')); return }
    setBusy(true)
    try {
      setProfile(await api.updateProfile({ fullName: name.trim(), phone: phone.trim() }))
      nav(next, { replace: true })
    } catch (err) { setError(t(err.message)) } finally { setBusy(false) }
  }

  return (
    <Screen glow="top" className={s.auth}>
      <h1>{welcome ? t('Welcome! Who are you?') : t('A bit about you')}</h1>
      <p>{t('The office uses this to confirm your booking on WhatsApp.')}</p>
      <form className="stack" onSubmit={save} style={{ textAlign: 'start' }}>
        <Field label={t('Full name')} id="name">
          <input id="name" className="input" autoComplete="name" placeholder={t('e.g. Ahmed Karim')} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label={t('Phone (WhatsApp)')} id="phone">
          <input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="+964 750 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        {error && <p className={s.error} role="alert">{error}</p>}
        <Button type="submit" full loading={busy}>{t('Continue')}</Button>
      </form>
    </Screen>
  )
}
