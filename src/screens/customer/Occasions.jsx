import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronRight } from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import { Button } from '../../components'
import { BottomBar, Screen, TopBar } from '../../components/ui'
import { useI18n } from '../../i18n/I18n'
import { askWhatsApp, waLink } from '../../lib/config'
import { OCCASIONS, PathIcon } from '../../lib/occasions'
import s from './Occasions.module.css'

const LIST = OCCASIONS.filter((o) => o.packages)

/** Special occasions: the hub with every occasion */
export function OccasionsHub() {
  const { t } = useI18n()
  return (
    <Screen wide glow="top">
      <TopBar back="/home" />
      <div>
        <p className="eyebrow">{t('SPECIAL OCCASIONS')}</p>
        <h1 className="title" style={{ marginTop: 6 }}>{t("What's the plan?")}</h1>
      </div>
      <div className="stack">
        {LIST.map((o) => (
          <Link key={o.key} to={`/occasions/${o.key}`} className={`${s.card}${o.top ? ' ' + s.top : ''} dark-zone`}>
            <img className={s.bg} src={o.img} alt="" loading="lazy" />
            <span className={s.ico}><PathIcon d={o.d} /></span>
            <span className="grow">
              {o.top && <span className={s.badge}>{t('MOST BOOKED')}</span>}
              <b>{t(o.name)}</b>
              <small>{t(o.line)}</small>
            </span>
            {o.from ? <span className={s.from}>{t('from {p}', { p: '$' + o.from })}</span> : null}
            <ChevronRight className="flip-rtl" aria-hidden="true" />
          </Link>
        ))}
      </div>
      <a className={s.ask} href={waLink()} onClick={askWhatsApp} target="_blank" rel="noreferrer">
        <WhatsAppIcon green />
        <span className="grow"><b>{t('Something else?')}</b><small>{t('Graduation, tours, VIP guests: tell us on WhatsApp')}</small></span>
        <span className={s.askBtn}>{t('Ask')}</span>
      </a>
    </Screen>
  )
}

/** One occasion: packages and the details we need for it */
export function OccasionDetail() {
  const { key } = useParams()
  const o = LIST.find((x) => x.key === key)
  const { t } = useI18n()
  const nav = useNavigate()
  const [pkg, setPkg] = useState(0)
  if (!o) return <Navigate to="/occasions" replace />
  const [pName] = o.packages[pkg]
  const airport = key === 'airport'
  const Row = airport ? 'button' : 'div' // only Explore Erbil has a choice; the rest is information
  const ask = airport && pName === 'With driver' // the driver's price is agreed on WhatsApp

  function next() {
    if (ask) { askWhatsApp(); return }
    nav(`/search?occasion=${encodeURIComponent(o.tag)}`)
  }

  return (
    <Screen bar glow="top">
      <TopBar back="/occasions" />
      <div className={`${s.hero} dark-zone`}>
        <img src={o.img} alt="" />
        <div><p className="eyebrow">{t('SPECIAL OCCASIONS')}</p><h1 className="title-md" style={{ marginTop: 4 }}>{t(o.name)}</h1></div>
      </div>
      <p className="muted" style={{ lineHeight: 1.5, marginTop: -4 }}>{t(o.intro)}</p>

      <h2 className={s.h}>{t(airport ? 'How do you want to explore?' : 'Packages')}</h2>
      <div className="stack" role={airport ? 'radiogroup' : undefined} aria-label={airport ? t('How do you want to explore?') : undefined}>
        {o.packages.map(([name, price, desc], i) => (
          <Row key={name} {...(airport ? { type: 'button', role: 'radio', 'aria-checked': pkg === i, onClick: () => setPkg(i) } : {})} className={`choice${airport && pkg === i ? ' on' : ''}`}>
            <span className="grow"><b>{t(name)}</b><small>{t(desc)}</small></span>
            {price && <b className="lime-text" style={{ whiteSpace: 'nowrap' }}>{t(price)}</b>}
          </Row>
        ))}
      </div>

      {ask && <p className="notice plain">{t('We tell you the price of the driver on WhatsApp.')}</p>}
      {key === 'driver' && <p className="notice plain">{t("Fuel and the driver's time are included. Waiting time between stops is free.")}</p>}

      <h2 className={s.h}>{t('Included')}</h2>
      <ul className={s.inc}>
        {o.includes.map((x) => <li key={x}><Check aria-hidden="true" />{t(x)}</li>)}
      </ul>

      <BottomBar>
        <Button full onClick={next} icon={ask ? <WhatsAppIcon /> : undefined}>{t(ask ? 'Ask on WhatsApp' : 'Choose a car')}</Button>
      </BottomBar>
    </Screen>
  )
}
