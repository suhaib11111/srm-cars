import { useEffect, useRef, useState } from 'react'
import { Rotate3d, X } from 'lucide-react'
import { useI18n } from '../i18n/I18n'
import styles from './Spin360.module.css'
import { asset } from '../lib/asset'

/**
 * 360° view from photos taken walking around the car (in order).
 * Drag to turn; the two nearest photos blend so the turn looks smooth, like a 3D model.
 */
export default function Spin360({ frames, title, onClose }) {
  const { t } = useI18n()
  const n = frames.length
  const [pos, setPos] = useState(0)          // 0 … n (float): which angle we are at
  const [loaded, setLoaded] = useState(0)
  const drag = useRef(null)
  const vel = useRef(0)
  const raf = useRef(0)
  const auto = useRef(true)
  const box = useRef(null)

  // load every angle first so turning never waits
  useEffect(() => {
    let done = 0
    frames.forEach((src) => { const im = new Image(); im.onload = im.onerror = () => setLoaded(++done); im.src = src })
  }, [frames])
  const ready = loaded >= n

  // one slow turn on its own, then a little "glide" after letting go
  useEffect(() => {
    if (!ready) return
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let last = performance.now(), turned = 0
    const tick = (now) => {
      const dt = Math.min(64, now - last); last = now
      if (!drag.current) {
        if (auto.current && !reduce) {
          const step = (n / 5200) * dt; turned += step; setPos((p) => (p + step) % n)
          if (turned >= n) auto.current = false
        } else if (!reduce && Math.abs(vel.current) > 0.0004) {
          // inertia: keeps turning after a flick and slows down smoothly (the same on 60 Hz and 120 Hz screens)
          setPos((p) => (((p + vel.current * dt) % n) + n) % n); vel.current *= Math.pow(0.95, dt / 16.7)
        }
      }
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [ready, n])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
      if (e.key === 'ArrowLeft') { auto.current = false; setPos((p) => (p - 1 + n) % n) }
      if (e.key === 'ArrowRight') { auto.current = false; setPos((p) => (p + 1) % n) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [n, onClose])

  const perPx = () => n / ((box.current?.clientWidth || 360) * 1.1) // one swipe across ≈ one full turn
  const down = (e) => { auto.current = false; vel.current = 0; drag.current = { x: e.clientX, t: performance.now() }; e.currentTarget.setPointerCapture?.(e.pointerId) }
  const move = (e) => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x, now = performance.now()
    const d = -dx * perPx()
    setPos((p) => (((p + d) % n) + n) % n)
    // smoothed speed of the finger, so one jumpy move doesn't fling the car
    const v = d / Math.max(8, now - drag.current.t)
    vel.current = vel.current * 0.4 + v * 0.6
    drag.current = { x: e.clientX, t: now }
  }
  // a finger that stopped before letting go should not throw the car
  const up = () => { if (drag.current && performance.now() - drag.current.t > 90) vel.current = 0; drag.current = null }

  const a = Math.floor(pos) % n, b = (a + 1) % n, mix = pos - Math.floor(pos)

  return (
    <div className={`${styles.overlay} dark-zone`} role="dialog" aria-modal="true" aria-label={t('360° view of {car}', { car: title })}>
      <header className={styles.head}>
        <span className={styles.badge}><Rotate3d aria-hidden="true" />360°</span>
        <b>{title}</b>
        <button type="button" className={styles.close} onClick={onClose} aria-label={t('Close')}><X /></button>
      </header>
      <div
        ref={box}
        className={styles.stage}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      >
        <span className={styles.floor} aria-hidden="true" />
        {ready ? (
          <>
            <img src={asset(frames[a])} alt={title} draggable="false" />
            <img src={asset(frames[b])} alt="" draggable="false" style={{ opacity: mix }} aria-hidden="true" />
          </>
        ) : (
          <div className={styles.loading}><span style={{ transform: `scaleX(${loaded / n})` }} />{t('Loading 360° view… {a}/{b}', { a: loaded, b: n })}</div>
        )}
      </div>
      <label className={styles.slider}>
        <span className="sr-only">{t('Turn the car')}</span>
        <input type="range" min="0" max={n - 0.01} step="0.01" value={pos} onChange={(e) => { auto.current = false; setPos(+e.target.value) }} />
      </label>
      <p className={styles.hint}>{t('Drag the car to turn it all the way around')}</p>
    </div>
  )
}
