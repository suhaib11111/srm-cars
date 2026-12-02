import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Check, ChevronRight } from 'lucide-react'
import WhatsAppIcon from '../../components/WhatsAppIcon'
import { Button, Chip } from '../../components'
import { BottomBar, Field, Screen, Stepper, TopBar } from '../../components/ui'
import { useI18n } from '../../i18n/I18n'
import { askWhatsApp, waLink } from '../../lib/config'
import { OCCASIONS, PathIcon } from '../../lib/occasions'
import { useApp } from '../../state/App'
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
            <span className={s.from}>{t('from {p}', { p: '$' + o.from })}</span>
            <ChevronRight className="flip-rtl" aria-hidden="true" />
          </Link>
        ))}
      </div>
      <a className={s.ask} href={waLink(t('Hello SRM CARS, I need a car for a special occasion.'))} onClick={(e) => askWhatsApp(t('Hello SRM CARS, I need a car for a special occasion.'), e)} target="_blank" rel="noreferrer">
        <WhatsAppIcon green />
        <span className="grow"><b>{t('Something else?')}</b><small>{t('Graduation, tours, VIP guests: tell us on WhatsApp')}</small></span>
        <span className={s.askBtn}>{t('Ask')}</span>
      </a>
    </Screen>
  )
}

const COLOURS = [['White', '#f3f5f9'], ['Red', '#e5767a'], ['Gold', '#d6b25e'], ['Pink', '#f2a7c3']]
const LANGS = ['Kurdish', 'Arabic', 'English', 'Turkish', 'Persian']

/** One occasion: packages and the details we need for it */
export function OccasionDetail() {
  const { key } = useParams()
  const o = LIST.find((x) => x.key === key)
  const { t } = useI18n()
  const nav = useNavigate()
  const { setDraft } = useApp()
  const [pkg, setPkg] = useState(0)
  const [dir, setDir] = useState('from')
  const [flight, setFlight] = useState('')
  const [pax, setPax] = useState(2)
  const [bags, setBags] = useState(2)
  const [langs, setLangs] = useState(['Kurdish', 'Arabic'])
  const [colour, setColour] = useState('White')
  const [hall, setHall] = useState('')
  if (!o) return <Navigate to="/occasions" replace />
  const [pName, pPrice] = o.packages[pkg]

  function next() {
    const details = { package: pName, packagePrice: pPrice }
    if (key === 'airport') Object.assign(details, { direction: dir === 'from' ? 'From the airport' : 'To the airport', flight, passengers: pax, bags })
    if (key === 'driver') Object.assign(details, { driverLanguages: langs })
    if (key === 'wedding') Object.assign(details, { decoration: colour, hall })
    setDraft(null)
    setDraft({ occasion: o.tag, details })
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

      <h2 className={s.h}>{t('Choose a package')}</h2>
      <div className="stack" role="radiogroup" aria-label={t('Choose a package')}>
        {o.packages.map(([name, price, desc], i) => (
          <button key={name} type="button" role="radio" aria-checked={pkg === i} className={`choice${pkg === i ? ' on' : ''}`} onClick={() => setPkg(i)}>
            <span className="grow"><b>{t(name)}</b><small>{t(desc)}</small></span>
            <b className="lime-text" style={{ whiteSpace: 'nowrap' }}>{t(price)}</b>
          </button>
        ))}
      </div>

      {key === 'airport' && (
        <>
          <div className="seg" role="radiogroup" aria-label={t('Direction')}>
            {[['from', 'From the airport'], ['to', 'To the airport']].map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={dir === v} className={`seg-btn${dir === v ? ' on' : ''}`} onClick={() => setDir(v)}>{t(l)}</button>
            ))}
          </div>
          <Field label={t('Flight number')} id="flight">
            <input id="flight" className="input" placeholder={t('e.g. TK 1218')} value={flight} onChange={(e) => setFlight(e.target.value.toUpperCase())} dir="ltr" />
          </Field>
          <div className="between"><b>{t('Passengers')}</b><Stepper label={t('Passengers')} value={pax} onChange={setPax} min={1} max={14} /></div>
          <div className="between"><b>{t('Large bags')}</b><Stepper label={t('Large bags')} value={bags} onChange={setBags} min={0} max={12} /></div>
          <p className="notice plain">{t('Your driver tracks the flight and waits 60 minutes free if it lands late.')}</p>
        </>
      )}

      {key === 'driver' && (
        <>
          <h2 className={s.h}>{t('Driver speaks')}</h2>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {LANGS.map((l) => {
              const on = langs.includes(l)
              return <Chip key={l} tone="lime" selected={on} onClick={() => setLangs(on ? langs.filter((x) => x !== l) : [...langs, l])}>{t(l)}</Chip>
            })}
          </div>
          <p className="notice plain">{t("Fuel and the driver's time are included. Waiting time between stops is free.")}</p>
        </>
      )}

      {key === 'wedding' && (
        <>
          <h2 className={s.h}>{t('Decoration colour')}</h2>
          <div className="row" role="radiogroup" aria-label={t('Decoration colour')} style={{ flexWrap: 'wrap' }}>
            {COLOURS.map(([name, hex]) => (
              <button key={name} type="button" role="radio" aria-checked={colour === name} className={`${s.colour}${colour === name ? ' ' + s.colourOn : ''}`} onClick={() => setColour(name)}>
                <i style={{ background: hex }} aria-hidden="true" />{t(name)}
              </button>
            ))}
          </div>
          <Field label={t('Wedding hall or address')} id="hall">
            <input id="hall" className="input" placeholder={t('e.g. Rotana Hall, Erbil')} value={hall} onChange={(e) => setHall(e.target.value)} />
          </Field>
        </>
      )}

      <h2 className={s.h}>{t('Included')}</h2>
      <ul className={s.inc}>
        {o.includes.map((x) => <li key={x}><Check aria-hidden="true" />{t(x)}</li>)}
      </ul>

      <BottomBar>
        <div className="price grow"><b>{t(pPrice)}</b><small>{t(pName)}</small></div>
        <Button onClick={next}>{t('Choose a car')}</Button>
      </BottomBar>
    </Screen>
  )
}
