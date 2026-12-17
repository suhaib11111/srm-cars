// One set of timings for every animation, so the whole app moves the same way.
// The same values are CSS variables in styles/theme.css (--dur-fast, --ease-enter, …) for CSS animations.
// Rule: only transform and opacity move (they run on the GPU and never make the page re-flow).
export const DUR = { fast: 0.15, base: 0.22, slow: 0.32 } // seconds: buttons/toggles · cards/sheets · pages
export const EASE = { enter: [0.16, 1, 0.3, 1], exit: [0.4, 0, 1, 1] }
export const SPRING = { type: 'spring', stiffness: 400, damping: 35 } // sheets and anything dragged

export const enter = (d = DUR.base, delay = 0) => ({ duration: d, ease: EASE.enter, delay })
export const exit = (d = DUR.fast) => ({ duration: d, ease: EASE.exit })

/** The person asked the phone for less motion: fade only, nothing slides */
export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Short stagger for lists that appear: 40 ms each, the 6th item and later all wait the same */
export const stagger = (i, step = 0.04, max = 6) => Math.min(i, max - 1) * step

/* ───────── shared-photo page change (car card → car page) ─────────
 * Uses the browser's View Transitions: the photo of the tapped card grows into the big photo on the car page,
 * and shrinks back when the car page's own Back button is used. Browsers without it just change the page. */
const routeWaiters = new Set()
/** Called by the app every time a new route is on screen */
export function routeRendered() { routeWaiters.forEach((f) => f()); routeWaiters.clear() }
const nextRoute = (ms = 450) => new Promise((ok) => { routeWaiters.add(ok); setTimeout(ok, ms) })

const canMorph = () => typeof document !== 'undefined' && !!document.startViewTransition && !reduced()
export const PHOTO_NAME = 'car-photo'

function run(update) {
  const root = document.documentElement
  root.classList.add('vt') // pages skip their own slide-in while the browser animates
  try {
    const vt = document.startViewTransition(update)
    // when it ends the page is already in place: data-nav "none" so the page's own slide-in doesn't start now
    vt.finished.finally(() => { root.dataset.nav = 'none'; root.classList.remove('vt') })
    return vt
  } catch {
    root.classList.remove('vt'); update(); return null
  }
}

/** Open the car page from a card: the card's photo becomes the car page's photo */
export function openCar(navigate, to, photoEl, state) {
  if (!canMorph() || !photoEl) return navigate(to, { state })
  photoEl.style.viewTransitionName = PHOTO_NAME
  run(async () => {
    photoEl.style.viewTransitionName = ''
    navigate(to, { state })
    await nextRoute() // the router renders in a React transition, so wait until the car page is really on screen
  })
}

/** Back from the car page: the big photo shrinks into the card it came from (when that card is on the page) */
export function backFromCar(navigate, carId, fallback) {
  if (!canMorph() || !(window.history.state?.idx > 0)) return fallback()
  let img = null
  const vt = run(async () => {
    navigate(-1)
    await nextRoute()
    // the list may still be loading: wait a little (at most 0.4 s) for the card, back at its old scroll spot
    const find = () => document.querySelector(`[data-car-photo="${CSS.escape(String(carId))}"]`)
    for (let i = 0; i < 16 && !find(); i++) await new Promise((ok) => setTimeout(ok, 25))
    await new Promise((ok) => setTimeout(ok, 30))
    img = find()
    if (img) img.style.viewTransitionName = PHOTO_NAME
  })
  const clear = () => { if (img) img.style.viewTransitionName = '' }
  if (vt) vt.finished.then(clear, clear)
}
