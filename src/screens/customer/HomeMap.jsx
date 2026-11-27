import { useEffect, useRef } from 'react'
import { useI18n } from '../../i18n/I18n'
import s from './HomeMap.module.css'

// Decorative map of Erbil (not a real map): ring roads around the Citadel, the office pin and a few cars driving.
// Only transform/opacity animate. With "reduce motion" everything stays still.
const C = { x: 150, y: 140 }       // Citadel = centre of the ring roads
const PIN = { x: 214, y: 168 }     // SRM CARS office

// tiny top-view car (pointing up), 9×16
function TinyCar({ tone = 'dark' }) {
  return (
    <g className={tone === 'lime' ? s.carLime : s.car}>
      <rect x="-4.5" y="-8" width="9" height="16" rx="3" />
      <rect x="-3.2" y="-4.6" width="6.4" height="3.4" rx="1" className={s.glass} />
      <rect x="-3.2" y="2.4" width="6.4" height="2.6" rx="1" className={s.glass} />
    </g>
  )
}

export default function HomeMap({ available = null }) {
  const { t } = useI18n()
  const wrap = useRef(null)

  // parallax: the map scrolls up slower than the page
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => { if (wrap.current) wrap.current.style.transform = `translate3d(0, ${Math.min(window.scrollY, 400) * 0.45}px, 0)` })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf) }
  }, [])

  const blocks = []
  for (let x = -10; x < 400; x += 44) {
    for (let y = -6; y < 330; y += 38) {
      const k = (x * 7 + y * 13) % 5
      blocks.push(<rect key={`${x}-${y}`} x={x + 5} y={y + 5} width={34 - (k % 2) * 6} height={28 - (k % 3) * 4} rx="5" className={k === 0 ? s.park : s.block} />)
    }
  }

  return (
    <div className={s.map} aria-hidden="true">
      <div ref={wrap} className={s.wrap}>
        <svg viewBox="0 0 400 330" preserveAspectRatio="xMidYMid slice" className={s.svg}>
          <rect width="400" height="330" className={s.ground} />
          {blocks}
          {/* radial roads */}
          {[18, 105, 200, 285].map((a) => (
            <line key={a} x1={C.x} y1={C.y} x2={C.x + Math.cos((a * Math.PI) / 180) * 420} y2={C.y + Math.sin((a * Math.PI) / 180) * 420} className={s.road} />
          ))}
          <line x1="0" y1="250" x2="400" y2="214" className={s.road} />
          {/* ring roads: 30m and 60m */}
          <circle cx={C.x} cy={C.y} r="58" className={s.ring} />
          <circle cx={C.x} cy={C.y} r="112" className={s.ringBig} />
          <circle cx={C.x} cy={C.y} r="112" className={s.lane} />
          {/* the Citadel */}
          <ellipse cx={C.x} cy={C.y} rx="24" ry="18" className={s.citadel} />
          <text x={C.x} y={C.y + 4} className={s.label}>{t('Erbil Citadel')}</text>
          <text x={C.x + 30} y={C.y - 118} className={s.label}>{t('60m Street')}</text>

          {/* cars driving round the rings and along a road */}
          <g className={`${s.orbit} ${s.o1}`} style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
            <g transform={`translate(${C.x + 112} ${C.y}) rotate(180)`}><TinyCar /></g>
          </g>
          <g className={`${s.orbit} ${s.o2}`} style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
            <g transform={`translate(${C.x} ${C.y - 58}) rotate(-90)`}><TinyCar tone="lime" /></g>
          </g>
          <g className={`${s.orbit} ${s.o3}`} style={{ transformOrigin: `${C.x}px ${C.y}px` }}>
            <g transform={`translate(${C.x - 112} ${C.y}) rotate(0)`}><TinyCar /></g>
          </g>
          <g className={s.straight}>
            <g transform="translate(20 247) rotate(85)"><TinyCar tone="lime" /></g>
          </g>

          {/* office pin with pulse + "cars available" pill */}
          <g transform={`translate(${PIN.x} ${PIN.y})`}>
            <circle r="9" className={s.pulse} />
            <circle r="9" className={`${s.pulse} ${s.pulse2}`} />
            <path d="M0 6c-6-7-11-11.5-11-17.5a11 11 0 0 1 22 0C11-5.5 6-1 0 6z" className={s.pin} />
            <circle cy="-11.5" r="4" className={s.pinDot} />
            {available != null && <g transform="translate(0 22)" className={s.pillIn}>
              <rect x="-50" y="-10" width="100" height="20" rx="10" className={s.pill} />
              <circle cx="-38" cy="0" r="3" className={s.blink} />
              <text x="4" y="3.6" className={s.pillText}>{t('{n} cars available', { n: available })}</text>
            </g>}
          </g>
        </svg>
      </div>
      <span className={s.fade} />
    </div>
  )
}
