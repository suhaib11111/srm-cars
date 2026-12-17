import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { RefreshCw } from 'lucide-react'
import { reduced } from '../lib/motion'

const PULL = 70 // px of finger travel (after damping) that counts as "refresh"

/** Phones: pull the list down from the very top to load it again. Shows a small round arrow that turns as you pull.
 *  Moves only with transform (set straight on the element), so pulling never re-renders the page. */
export default function PullToRefresh({ onRefresh, busy = false }) {
  const dot = useRef(null)
  const state = useRef({ y0: null, d: 0, spinning: false })
  const busyRef = useRef(busy)
  busyRef.current = busy
  const refresh = useRef(onRefresh)
  refresh.current = onRefresh

  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) return undefined
    const root = document.documentElement
    const before = root.style.overscrollBehaviorY
    root.style.overscrollBehaviorY = 'contain' // the browser's own pull-to-reload would reload the whole page
    const st = state.current
    const show = (d, turn, ease) => {
      const el = dot.current
      if (!el) return
      el.style.transition = ease ? 'transform 220ms cubic-bezier(0.16,1,0.3,1), opacity 220ms' : 'none'
      el.style.transform = `translate(-50%, ${d - 56}px) rotate(${turn}deg)`
      el.style.opacity = String(Math.min(1, d / PULL))
    }
    const start = (e) => { if (!st.spinning && window.scrollY <= 0 && e.touches.length === 1) { st.y0 = e.touches[0].clientY; st.d = 0 } }
    const move = (e) => {
      if (st.y0 === null) return
      const dy = e.touches[0].clientY - st.y0
      if (dy <= 0 || window.scrollY > 0) { if (st.d) show(0, 0, true); st.d = 0; return }
      st.d = Math.min(PULL * 1.5, dy * 0.5)
      show(st.d, reduced() ? 0 : st.d * 4, false)
    }
    const end = () => {
      if (st.y0 === null) return
      st.y0 = null
      if (st.d < PULL) { show(0, 0, true); st.d = 0; return }
      st.spinning = true
      show(PULL, 0, true)
      dot.current?.classList.add('ptr-spin')
      const t0 = Date.now()
      Promise.resolve(refresh.current()).finally(() => {
        // keep turning until the list is back (at least half a second, so it doesn't flash)
        const wait = () => (busyRef.current || Date.now() - t0 < 500 ? setTimeout(wait, 100) : done())
        const done = () => { dot.current?.classList.remove('ptr-spin'); show(0, 0, true); st.spinning = false; st.d = 0 }
        setTimeout(wait, 120)
      })
    }
    window.addEventListener('touchstart', start, { passive: true })
    window.addEventListener('touchmove', move, { passive: true })
    window.addEventListener('touchend', end)
    window.addEventListener('touchcancel', end)
    return () => {
      root.style.overscrollBehaviorY = before
      window.removeEventListener('touchstart', start)
      window.removeEventListener('touchmove', move)
      window.removeEventListener('touchend', end)
      window.removeEventListener('touchcancel', end)
    }
  }, [])

  return createPortal(<span ref={dot} className="ptr" aria-hidden="true"><RefreshCw /></span>, document.body)
}
