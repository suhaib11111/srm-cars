import { Link, useNavigate } from 'react-router-dom'
import { Bell, Camera, ChevronRight, Palette, CreditCard, FileText, Gift, Heart, LayoutDashboard, LifeBuoy, LogOut, MapPin, Phone, ShieldCheck, Truck, UserPen, Globe } from 'lucide-react'
import { LanguageMenu, Loading, Screen, Segmented, TopBar } from '../../components/ui'
import { useState } from 'react'
import { getTheme, setTheme } from '../../lib/theme'
import CREDITS from '../../lib/photoCredits.json'
import api, { isDemo } from '../../data/api'
import { LANGUAGES, useI18n } from '../../i18n/I18n'
import { askWhatsApp, OFFICE, telLink } from '../../lib/config'
import { rentalDays } from '../../lib/pricing'
import { useApp, useLoad } from '../../state/App'
import s from './Account.module.css'
import { asset, staffPage } from '../../lib/asset'

export default function Profile() {
  const { t, lang } = useI18n()
  const nav = useNavigate()
  const { profile, isStaff, isManager } = useApp()
  const list = useLoad(() => api.myBookings(), [])
  const docs = useLoad(() => api.myDocuments(), [])
  const [theme, setThemeState] = useState(getTheme())
  if (!profile) return <Screen nav><Loading rows={3} /></Screen>

  const done = (list.data || []).filter((b) => b.status === 'completed')
  const days = done.reduce((x, b) => x + rentalDays(b.startsAt, b.endsAt), 0)
  const late = done.filter((b) => b.returnedAt && new Date(b.returnedAt) - new Date(b.endsAt) > 3600e3).length
  const d = docs.data || {}
  const kinds = ['id_front', 'id_back', 'licence_front', 'licence_back']
  const allVerified = kinds.every((k) => d[k]?.verified)
  const uploaded = kinds.filter((k) => d[k]).length

  async function logout() { await api.signOut(); nav('/', { replace: true }) }

  const Row = ({ to, href, onClick, icon: Icon, label, value, danger }) => {
    const inner = (<>
      <span className="ico" style={danger ? { background: 'rgba(229, 118, 122, .14)', color: '#e5767a' } : undefined}><Icon /></span>
      <b className="grow" style={danger ? { color: '#e5767a' } : undefined}>{label}</b>
      {value && <span className={s.rowValue}>{value}</span>}
      {!danger && <ChevronRight className="chev flip-rtl" aria-hidden="true" />}
    </>)
    if (to) return <Link to={to} className="list-row">{inner}</Link>
    if (href) return <a href={href} {...(href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noreferrer' })} className="list-row">{inner}</a>
    return <button type="button" className="list-row" onClick={onClick}>{inner}</button>
  }

  return (
    <Screen nav glow="top">
      <div className="center stack" style={{ gap: 6 }}>
        <div className={s.avatarBig}>{(profile.fullName || '?')[0].toUpperCase()}</div>
        <h1 className="title-md" style={{ marginTop: 8 }}>{profile.fullName || t('Your name')}</h1>
        <p className="muted small" dir="ltr">{profile.phone || profile.email}</p>
        <div>
          {allVerified
            ? <span className={s.verified}><ShieldCheck />{t('Documents verified')}</span>
            : <Link to="/documents" className={s.verified}><FileText />{uploaded === 4 ? t('Documents being checked') : t('Add your ID and licence')}</Link>}
        </div>
      </div>

      <div className="tiles">
        <div className="tile"><b>{done.length}</b><small>{t('Trips')}</small></div>
        <div className="tile"><b>{days}</b><small>{t('Days rented')}</small></div>
        <div className="tile"><b>{late}</b><small>{t('Late returns')}</small></div>
      </div>

      <nav className="list" aria-label={t('Account')}>
        <Row to="/documents" icon={FileText} label={t('My documents')} value={t('ID · Licence')} />
        <Row to="/saved" icon={Heart} label={t('Saved cars')} />
        <Row to="/rewards" icon={Gift} label={t('Rewards')} />
        <Row to="/notifications" icon={Bell} label={t('Notifications')} value={t('WhatsApp & app')} />
        <div className="list-row"><span className="ico"><CreditCard /></span><b className="grow">{t('Payment')}</b><span className={s.rowValue}>{t('Cash at pick-up')}</span></div>
        <Row to="/about-you" icon={UserPen} label={t('Name and phone')} />
        <div className="list-row" style={{ cursor: 'default' }}>
          <span className="ico"><Globe /></span>
          <b className="grow">{t('Language')}</b>
          <span className={s.rowValue}>{LANGUAGES.find((l) => l.code === lang)?.native}</span>
          <LanguageMenu />
        </div>
        <div className="list-row" style={{ flexWrap: 'wrap' }}>
          <span className="ico"><Palette /></span>
          <b style={{ flex: '1 0 auto' }}>{t('Appearance')}</b>
          <div style={{ width: 210 }}>
            <Segmented label={t('Appearance')} value={theme} onChange={(v) => { setTheme(v); setThemeState(v) }}
              options={[{ value: 'light', label: t('Light') }, { value: 'dark', label: t('Dark') }, { value: 'auto', label: t('System') }]} />
          </div>
        </div>
        <Row onClick={() => askWhatsApp(t('Hello SRM CARS, I need help.'))} icon={LifeBuoy} label={t('Help & support')} value={t('Chat on WhatsApp')} />
        {OFFICE.phones.map((p) => <Row key={p} href={telLink(p)} icon={Phone} label={t('Call office')} value={<bdi dir="ltr">{p}</bdi>} />)}
        <Row href={OFFICE.maps} icon={MapPin} label={t('SRM CARS office')} value={t('Get directions')} />
        <Row to="/credits" icon={Camera} label={t('Photo credits')} />
      </nav>

      {(isStaff || isManager) && (
        <nav className="list" aria-label={t('Work')}>
          {(isStaff || isManager) && <Row href={staffPage('/staff')} icon={Truck} label={t('Staff page')} />}
        </nav>
      )}

      <nav className="list">
        <Row icon={LogOut} label={t('Log out')} onClick={logout} danger />
      </nav>
      {isDemo && <p className="tiny faint center">{t('Demo mode: data is saved only in this browser.')}</p>}
    </Screen>
  )
}

/** Photos from Wikimedia Commons need the photographer's name and licence shown */
export function Credits() {
  const { t } = useI18n()
  return (
    <Screen glow="top">
      <TopBar title={t('Photo credits')} back="/profile" />
      <p className="muted small">{t('Sample photos from Wikimedia Commons. The office replaces them with photos of its own cars.')}</p>
      <div className="list">
        {CREDITS.map((c) => (
          <a key={c.file} href={c.source} target="_blank" rel="noreferrer" className="list-row">
            <img src={asset(c.file)} alt="" style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 10, flex: 'none' }} loading="lazy" />
            <span className="grow" style={{ minWidth: 0 }}><b style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.title.replace(/\.[a-z]+$/i, '')}</b><small>{c.artist} · {c.license}</small></span>
          </a>
        ))}
      </div>
    </Screen>
  )
}
