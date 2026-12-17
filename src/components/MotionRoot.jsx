import { useLayoutEffect, useRef } from 'react'
import { LazyMotion, MotionConfig } from 'motion/react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { DUR, EASE, routeRendered } from '../lib/motion'

const features = () => import('../lib/motion-features').then((m) => m.default)

/** Wraps each app once: shared animation settings, and "less motion" from the phone's settings is respected
 *  (moves become fades). The engine's heavier part loads in the background. */
export default function MotionRoot({ children }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: DUR.base, ease: EASE.enter }}>
        {children}
      </MotionConfig>
    </LazyMotion>
  )
}

// Where each page was scrolled to, so Back returns to the same spot (and the car photo can shrink back into its card)
const scrolls = new Map()
let current = null
let started = false // the first page is on screen

/** true while coming back to a page with Back: its list shows at once (no entrance), so it can be found where it was */
export function useBackNav() {
  return useNavigationType() === 'POP' && started
}
if (typeof window !== 'undefined') {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  let ticking = false
  window.addEventListener('scroll', () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => { ticking = false; if (current) scrolls.set(current, window.scrollY) })
  }, { passive: true })
}

/** Tells the page animations whether we went forward or Back, opens new pages at the top, puts Back where it was,
 *  and lets a photo morph wait for the new page.
 *  key: what counts as "a new page" (the staff page also counts its sections, ?tab=…). */
export function useRouteMotion(key) {
  const type = useNavigationType()
  const loc = useLocation()
  const first = useRef(true)
  const path = useRef(loc.pathname)
  useLayoutEffect(() => {
    const back = !first.current && type === 'POP'
    document.documentElement.dataset.nav = back ? 'back' : 'forward'
    current = loc.key
    if (!first.current) {
      if (back) {
        // the page may still be loading its list: keep trying for a moment until it is tall enough
        const want = scrolls.get(loc.key) || 0
        const at = loc.key
        const go = (n) => { if (current !== at) return; window.scrollTo(0, want); if (Math.abs(window.scrollY - want) > 2 && n < 40) setTimeout(() => go(n + 1), 25) }
        go(0)
      }
      else if (path.current !== loc.pathname) window.scrollTo(0, 0)
    }
    path.current = loc.pathname
    first.current = false
    started = true
    routeRendered()
  }, [key ?? loc.key]) // eslint-disable-line react-hooks/exhaustive-deps
}
