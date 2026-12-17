import { useMemo } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { useBackNav } from '../../components/MotionRoot'
import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import { CarCard, Chip } from '../../components'
import { Empty, ErrorNote, Loading, Screen, SectionHead } from '../../components/ui'
import api from '../../data/api'
import { useI18n } from '../../i18n/I18n'
import { OCCASION_TAGS } from '../../lib/occasions'
import { isMonthly, monthCost } from '../../lib/pricing'
import { useLoad } from '../../state/App'
import { carSub } from './Home'
import { DUR, enter, exit, SPRING, stagger } from '../../lib/motion'
import s from './Search.module.css'

const STEP = 100 // one bar of the little chart
const DEF = { min: 0, max: 1000 } // per month

/** Budget & filters: only cars inside the price range show. Settings live in the address, so Back keeps them. */
export default function Search() {
  const { t, money } = useI18n()
  const [params, setParams] = useSearchParams()
  // quiet refresh: a car rented out at the office gets its sticker here too
  const cars = useLoad(() => api.listCars(), [], 60e3, 'cars')
  const all = cars.data || []
  const top = Math.max(DEF.max, Math.ceil(Math.max(0, ...all.map(monthCost)) / STEP) * STEP)

  const min = +(params.get('min') ?? DEF.min)
  const max = +(params.get('max') ?? top)
  const occ = params.get('occasion') || 'Any'
  const gear = params.get('gear') || 'Any'
  const q = (params.get('q') || '').trim().toLowerCase()

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v === null || v === 'Any' || v === '' ? next.delete(k) : next.set(k, v)))
    setParams(next, { replace: true })
  }

  const results = all.filter((c) =>
    monthCost(c) >= min && monthCost(c) <= max &&
    (gear === 'Any' || c.gearbox === gear) &&
    (occ === 'Any' || c.occasions.includes(occ)) &&
    (!q || c.name.toLowerCase().includes(q) || c.type?.toLowerCase().includes(q)))
    .sort((a, b) => monthCost(a) - monthCost(b))

  const order = results.map((c) => c.id).join()
  const back = useBackNav()
  // Little bar chart of how many cars sit at each price
  const bars = useMemo(() => {
    const n = Math.max(1, top / STEP)
    const counts = Array.from({ length: n }, (_, i) => all.filter((c) => monthCost(c) > i * STEP && monthCost(c) <= (i + 1) * STEP).length)
    const peak = Math.max(1, ...counts)
    return counts.map((k, i) => ({ h: 6 + (k / peak) * 40, on: (i + 1) * STEP > min && i * STEP < max, k }))
  }, [all, top, min, max])

  const pct = (v) => (v / top) * 100

  return (
    <Screen nav wide glow="top">
      <header className="between">
        <h1 className="title-md">{t('Find a car')}</h1>
        <button type="button" className="link" onClick={() => setParams({}, { replace: true })}>{t('Reset')}</button>
      </header>

      {q && (
        <div className="row">
          <Chip selected tone="lime" icon={<X />} onClick={() => set({ q: null })}>“{params.get('q')}”</Chip>
        </div>
      )}

      <SectionHead title={t('Rent for')} />
      <div className="hscroll" style={{ marginTop: -6 }}>
        {['Any', ...OCCASION_TAGS].map((o) => (
          <Chip key={o} tone="lime" group="occasion" selected={occ === o} onClick={() => set({ occasion: o })}>{t(o)}</Chip>
        ))}
      </div>

      <section className="card" aria-labelledby="budget">
        <div className="between">
          <h2 id="budget" className={s.h}>{t('Budget per month')}</h2>
          <b className="lime-text">{money(min)} – {money(max)}</b>
        </div>
        <div className={s.bars} aria-hidden="true">
          {bars.map((b, i) => <span key={i} style={{ height: b.h }} className={b.on ? s.on : ''} />)}
        </div>
        <div className={s.range} style={{ '--a': pct(min) + '%', '--b': pct(max) + '%' }}>
          <label htmlFor="minR" className="sr-only">{t('Minimum price per month')}</label>
          <input id="minR" type="range" min={0} max={top} step={50} value={min}
            onChange={(e) => set({ min: Math.max(0, Math.min(+e.target.value, max - 50)) || null })} />
          <label htmlFor="maxR" className="sr-only">{t('Maximum price per month')}</label>
          <input id="maxR" type="range" min={0} max={top} step={50} value={max}
            onChange={(e) => { const v = Math.max(+e.target.value, min + 50); set({ max: v >= top ? null : v }) }} />
        </div>
        <div className={s.minmax}>
          <div><small>{t('Minimum')}</small><b>{money(min)}</b></div>
          <div><small>{t('Maximum')}</small><b>{money(max)}</b></div>
        </div>
        {all.some((c) => !isMonthly(c.specs)) && <p className="tiny faint" style={{ marginTop: 10 }}>{t('Cars with a daily price are counted as 30 days.')}</p>}
      </section>

      <SectionHead title={t('Gearbox')} />
      <div className="row" style={{ marginTop: -6 }}>
        {['Any', 'Automatic', 'Manual'].map((g) => (
          <Chip key={g} tone="lime" group="gear" selected={gear === g} onClick={() => set({ gear: g })}>{t(g)}</Chip>
        ))}
      </div>

      <div id="results" className="between" style={{ marginTop: 6 }}>
        <h2 className={s.h}>{t('{n} cars in your budget', { n: results.length })}</h2>
        <small className="faint">{t('Lowest price first')}</small>
      </div>
      <ErrorNote error={cars.error} onRetry={cars.reload} />
      {cars.loading && !cars.data ? <Loading rows={4} height={100} /> : (
        <div className="stack grid-cards" style={{ position: 'relative' }}>
          {/* cars slide to their new place when the budget or a filter changes; cars that drop out fade away */}
          <AnimatePresence initial={!back} mode="popLayout">
            {results.map((c, i) => (
              <m.div key={c.id} className="motion-item" layout layoutDependency={order} transition={{ layout: SPRING }}
                initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: enter(DUR.slow, stagger(i)) }} exit={{ opacity: 0, scale: 0.96, transition: exit() }}>
                <CarCard variant="row" car={{ ...c, subtitle: `${t(c.type || '')} · ${carSub(c, t)}` }} to={`/cars/${c.id}`} rented={!!c.back} />
              </m.div>
            ))}
          </AnimatePresence>
          {!results.length && (
            <Empty
              title={t('No cars between {a} and {b}.', { a: money(min), b: money(max) })}
              text={t('Try widening your budget.')}
              action={<button type="button" className="link" onClick={() => setParams({}, { replace: true })}>{t('Reset')}</button>}
            />
          )}
        </div>
      )}
    </Screen>
  )
}
