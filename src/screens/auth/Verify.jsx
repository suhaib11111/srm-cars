import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components'
import { Screen, TopBar } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import s from './Auth.module.css'

const LEN = 6

export default function Verify() {
  const { t } = useI18n()
  const nav = useNavigate()
  const { state } = useLocation()
  const email = state?.email
  const phone = state?.phone // signed in with a phone number: the code came by SMS
  const to = phone || email
  const [digits, setDigits] = useState(Array(LEN).fill(''))
  const [left, setLeft] = useState(60)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refs = useRef([])

  useEffect(() => { refs.current[0]?.focus() }, [])
  useEffect(() => {
    if (left <= 0) return
    const id = setTimeout(() => setLeft((x) => x - 1), 1000)
    return () => clearTimeout(id)
  }, [left])

  if (!to) return <Navigate to="/login" replace />
  const code = digits.join('')

  function put(i, value) {
    const only = value.replace(/\D/g, '')
    if (only.length > 1) { // pasted the whole code
      const next = only.slice(0, LEN).split('')
      setDigits(Array.from({ length: LEN }, (_, k) => next[k] || ''))
      refs.current[Math.min(next.length, LEN - 1)]?.focus()
      if (next.length === LEN) submit(next.join(''))
      return
    }
    const next = [...digits]; next[i] = only; setDigits(next); setError('')
    if (only && i < LEN - 1) refs.current[i + 1]?.focus()
    if (only && next.every(Boolean)) submit(next.join(''))
  }

  function key(i, e) {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus()
  }

  async function submit(value = code) {
    if (value.length !== LEN || busy) return
    setBusy(true); setError('')
    try {
      await (phone ? api.verifyPhoneCode(phone, value) : api.verifyEmailCode(email, value))
      const p = await api.getProfile().catch(() => null)
      const next = state?.from || '/home'
      nav(p && (!p.fullName || !p.phone) ? '/about-you' : next, { replace: true, state: { next } })
    } catch (err) {
      setError(t(err.message || (phone ? 'Wrong code. Check the SMS and try again.' : 'Wrong code. Check the email and try again.')))
      setDigits(Array(LEN).fill('')); refs.current[0]?.focus()
    } finally { setBusy(false) }
  }

  async function resend() {
    setLeft(60); setError('')
    try { await (phone ? api.sendPhoneCode(phone) : api.sendEmailCode(email)) } catch (err) { setError(t(err.message)) }
  }

  return (
    <Screen glow="bottom" className={s.auth}>
      <TopBar back="/login" />
      <h1>{t('Enter the code')}</h1>
      <p>{t('We sent a 6-digit code to')}<br /><b dir="ltr">{to}</b></p>
      <div className={s.codeBoxes} role="group" aria-label={t('6-digit code')}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => (refs.current[i] = el)}
            className={s.codeBox}
            value={d}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={i === 0 ? LEN : 1}
            aria-label={t('Digit {n}', { n: i + 1 })}
            onChange={(e) => put(i, e.target.value)}
            onKeyDown={(e) => key(i, e)}
          />
        ))}
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
      <p className={s.resend}>
        {t("Didn't get it?")}{' '}
        {left > 0
          ? <b>{t('Resend in {s}', { s: `0:${String(left).padStart(2, '0')}` })}</b>
          : <button type="button" className="link" onClick={resend}>{t('Resend code')}</button>}
      </p>
      <div className={s.verifyBottom}>
        <Button variant="dark" full loading={busy} disabled={code.length !== LEN} onClick={() => submit()}>{t('Verify & continue')}</Button>
      </div>
    </Screen>
  )
}
