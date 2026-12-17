import { useLayoutEffect, useRef } from 'react'
import { reduced } from '../lib/motion'

/** A number that counts up from 0 the first time it shows (about 0.7 s), then just changes.
 *  Writes straight into the text, so counting never re-renders the page. */
export default function CountUp({ value, format = (n) => String(n), duration = 700 }) {
  const el = useRef(null)
  const start = useRef(null)
  useLayoutEffect(() => {
    const n = Number(value) || 0
    if (start.current === null) start.current = reduced() ? -Infinity : performance.now()
    const from = start.current
    let raf = 0
    const tick = (now) => {
      const p = Math.min(1, (now - from) / duration)
      if (el.current) el.current.textContent = format(p >= 1 ? n : Math.round(n * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    tick(performance.now())
    return () => cancelAnimationFrame(raf)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={el} style={{ fontVariantNumeric: 'tabular-nums' }}>{format(Number(value) || 0)}</span>
}
