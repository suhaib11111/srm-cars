// Temporary page for checking the shared components in the browser.
// Not a real screen – it goes away once the screens are built.
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, Globe, MapPin, SlidersHorizontal } from 'lucide-react'
import {
  BrandMark, Button, CarCard, Chip, Glow, GlassCard, GlassNavbar, GoogleIcon, IconButton,
} from '../components'
import styles from './ComponentsPreview.module.css'

const CARS = [
  { id: 1, name: 'Toyota Camry', year: 2024, gearbox: 'Automatic', seats: 5, pricePerDay: 45 },
  { id: 2, name: 'Mercedes E-Class', subtitle: '2022 · Wedding favourite', pricePerDay: 95 },
]
const BRANDS = ['ALL', 'TOYOTA', 'HYUNDAI', 'KIA', 'NISSAN', 'MERCEDES']
const backTomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d })()

export default function ComponentsPreview() {
  const [rtl, setRtl] = useState(false)
  const [brand, setBrand] = useState('ALL')
  const [saved, setSaved] = useState({ 1: false, 2: true })
  const [langOpen, setLangOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    document.documentElement.dir = rtl ? 'rtl' : 'ltr'
    document.documentElement.lang = rtl ? 'ckb' : 'en'
    return () => { document.documentElement.dir = 'ltr'; document.documentElement.lang = 'en' }
  }, [rtl])

  const fakeSend = () => { setLoading(true); setTimeout(() => setLoading(false), 1500) }

  return (
    <main className={styles.page}>
      <Glow size={300} strength={0.4} style={{ insetInlineEnd: -90, top: -110 }} />

      <header className={styles.top}>
        <BrandMark />
        <div className={styles.dirSwitch} role="group" aria-label="Text direction">
          <Chip selected={!rtl} tone="lime" onClick={() => setRtl(false)}>LTR</Chip>
          <Chip selected={rtl} tone="lime" onClick={() => setRtl(true)}>RTL</Chip>
        </div>
      </header>
      <p className={styles.note}>
        Step 1 · shared components. Screens come in Step 2.
      </p>

      <Section title="Fonts and colours">
        <p className={styles.latin}>Rent a car in minutes.</p>
        <p className={styles.arabic} lang="ckb" dir="rtl">ئۆتۆمبێل بە کرێ بگرە لە چەند خولەکێکدا</p>
        <div className={styles.swatches}>
          <Swatch name="Black" hex="#000000" />
          <Swatch name="Sapphire" hex="#2F5FD0" />
          <Swatch name="Ink" hex="#0a0d14" />
        </div>
      </Section>

      <Section title="Button">
        <Button full>Send code</Button>
        <Button full variant="dark" iconEnd={<ArrowRight />}>Get started</Button>
        <Button full variant="glass" icon={<GoogleIcon />}>Continue with Google</Button>
        <div className={styles.rowWrap}>
          <Button size="md" loading={loading} onClick={fakeSend}>{loading ? 'Sending' : 'Try loading'}</Button>
          <Button size="md" disabled>Disabled</Button>
        </div>
      </Section>

      <Section title="IconButton">
        <div className={styles.rowWrap}>
          <IconButton label="Back" icon={<ArrowLeft />} flip />
          <IconButton label="Change city" icon={<MapPin />} text={<>ERBIL <ChevronDown size={14} /></>} />
          <IconButton
            label="Language"
            icon={<Globe />}
            text="EN"
            active={langOpen}
            aria-expanded={langOpen}
            onClick={() => setLangOpen((o) => !o)}
          />
          <IconButton label="Filters and budget" icon={<SlidersHorizontal />} variant="lime" size="sm" />
          <IconButton label="Next" icon={<ArrowRight />} variant="dark" flip />
        </div>
      </Section>

      <Section title="Chip">
        <div className={`${styles.scrollRow} no-scrollbar`}>
          {BRANDS.map((b) => (
            <Chip key={b} selected={brand === b} onClick={() => setBrand(b)}>{b}</Chip>
          ))}
        </div>
      </Section>

      <Section title="GlassCard">
        <GlassCard>
          <p className={styles.cardTitle}>Pay at pick-up</p>
          <p className={styles.cardText}>Glass card: white at 6% with a thin border.</p>
        </GlassCard>
        <GlassCard glow radius="md">
          <p className={styles.cardTitle}>With glow</p>
          <p className={styles.cardText}>The lime glow sits behind the text.</p>
        </GlassCard>
      </Section>

      <Section title="CarCard">
        {CARS.map((car) => (
          <CarCard
            key={car.id}
            car={car}
            to="/home"
            saved={saved[car.id]}
            onToggleSave={() => setSaved((s) => ({ ...s, [car.id]: !s[car.id] }))}
          />
        ))}
        <CarCard variant="row" car={CARS[0]} to="/home" />
        <CarCard variant="row" car={{ ...CARS[1], name: 'Hyundai Tucson', subtitle: '2023 · Automatic · 5 seats', pricePerDay: 60 }} to="/home" rentedUntil={backTomorrow} />
      </Section>

      <Section title="GlassNavbar">
        <p className={styles.cardText}>At the bottom of the screen. Tap the tabs: the active one becomes a lime pill.</p>
      </Section>

      <GlassNavbar />
    </main>
  )
}

function Section({ title, children }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.h2}>{title}</h2>
      <div className={styles.stack}>{children}</div>
    </section>
  )
}

function Swatch({ name, hex }) {
  return (
    <div className={styles.swatch}>
      <span style={{ background: hex }} />
      <b>{name}</b>
      <small>{hex}</small>
    </div>
  )
}

