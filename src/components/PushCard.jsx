// "Reminders on your phone": turn phone notifications on, test them, or (iPhone) add the app to the Home Screen first.
//   compact: the small Home version – only while it is still off, and it can be dismissed
import { useEffect, useState } from 'react'
import { Bell, BellOff, BellRing, Check, PlusSquare, Share, Smartphone, X } from 'lucide-react'
import Button from './Button'
import { useI18n } from '../i18n/I18n'
import { pushIsOn, pushState, testPush, turnOffPush, turnOnPush } from '../lib/push'
import s from './PushCard.module.css'

const DISMISSED = 'srm-push-later'

export default function PushCard({ compact = false }) {
  const { t } = useI18n()
  const [state, setState] = useState(() => pushState())
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [hidden, setHidden] = useState(() => { try { return compact && localStorage.getItem(DISMISSED) === '1' } catch { return false } })

  useEffect(() => { pushIsOn().then(setOn).catch(() => {}) }, [])

  async function run(kind, fn) {
    setBusy(kind); setMsg('')
    try { await fn() } catch (e) { setMsg(t(e.message || 'Something went wrong. Try again.')) } finally { setBusy(''); setState(pushState()) }
  }
  const enable = () => run('on', async () => { await turnOnPush(); setOn(true) })
  const disable = () => run('off', async () => { await turnOffPush(); setOn(false) })
  const test = () => run('test', async () => { await testPush(t('Notifications are on'), t('You will get your SRM CARS reminders here.')); setMsg(t('Test sent – it should arrive in a few seconds.')) })
  const later = () => { try { localStorage.setItem(DISMISSED, '1') } catch { /* ignore */ } setHidden(true) }

  if (state === 'unsupported') return compact ? null : <p className={s.small}>{t('This browser can’t show notifications.')}</p>
  if (compact && (on || hidden || state === 'denied')) return null

  if (on && !compact) {
    return (
      <section className={`${s.card} ${s.onCard}`} aria-live="polite">
        <span className={`${s.ico} ${s.icoOn}`}><BellRing aria-hidden="true" /></span>
        <div className={s.text}>
          <b>{t('Phone notifications are on')}</b>
          <p>{t('Return reminders and messages from the office arrive on this phone.')}</p>
          {msg && <p className={s.msg} role="status">{msg}</p>}
          <div className={s.row}>
            <Button size="md" variant="glass" loading={busy === 'test'} onClick={test}>{t('Send a test')}</Button>
            <button type="button" className={s.link} onClick={disable} disabled={!!busy}><BellOff aria-hidden="true" />{t('Turn off')}</button>
          </div>
        </div>
      </section>
    )
  }

  if (state === 'install') {
    return (
      <section className={s.card}>
        {compact && <button type="button" className={s.close} onClick={later} aria-label={t('Not now')}><X aria-hidden="true" /></button>}
        <span className={s.ico}><Smartphone aria-hidden="true" /></span>
        <div className={s.text}>
          <b>{t('Get reminders on your iPhone')}</b>
          <p>{t('Apple only sends notifications to apps on the Home Screen:')}</p>
          <ol className={s.steps}>
            <li><Share aria-hidden="true" />{t('Tap the Share button in Safari')}</li>
            <li><PlusSquare aria-hidden="true" />{t('Choose “Add to Home Screen”')}</li>
            <li><Bell aria-hidden="true" />{t('Open SRM CARS from the Home Screen and tap Turn on')}</li>
          </ol>
        </div>
      </section>
    )
  }

  if (state === 'denied') {
    return (
      <section className={s.card}>
        <span className={s.ico}><BellOff aria-hidden="true" /></span>
        <div className={s.text}>
          <b>{t('Notifications are blocked')}</b>
          <p>{t('Allow them for SRM CARS in your phone settings, then come back.')}</p>
        </div>
      </section>
    )
  }

  return (
    <section className={s.card}>
      {compact && <button type="button" className={s.close} onClick={later} aria-label={t('Not now')}><X aria-hidden="true" /></button>}
      <span className={s.ico}><Bell aria-hidden="true" /></span>
      <div className={s.text}>
        <b>{t('Reminders on your phone')}</b>
        <p>{t('We’ll remind you before your car is due back – even when the app is closed.')}</p>
        {msg && <p className={s.msg} role="alert">{msg}</p>}
        <div className={s.row}>
          <Button size="md" loading={busy === 'on'} icon={<Check />} onClick={enable}>{t('Turn on')}</Button>
          {compact && <button type="button" className={s.link} onClick={later}>{t('Not now')}</button>}
        </div>
      </div>
    </section>
  )
}
