// Soft click sounds for the staff page, made on the fly (no sound files to download).
// Turn on/off in Settings; the choice is kept on this device.
const KEY = 'srm-sound'
let ctx = null

export const soundOn = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
export function setSoundOn(on) {
  try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* private mode */ }
  if (on) play('select')
}

function audio() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

// one short note: starts at f Hz (glides to f2), fades out over dur seconds
function note(c, { f, f2, at = 0, dur = 0.08, vol = 0.05, type = 'sine' }) {
  const t0 = c.currentTime + 0.005 + at
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t0)
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  o.connect(g).connect(c.destination)
  o.start(t0)
  o.stop(t0 + dur + 0.03)
}

const SOUNDS = {
  tap: [{ f: 1500, f2: 1000, dur: 0.04, vol: 0.035, type: 'triangle' }],
  select: [{ f: 880, f2: 1320, dur: 0.07, vol: 0.045 }],
  next: [{ f: 660, dur: 0.08, vol: 0.045 }, { f: 990, at: 0.065, dur: 0.12, vol: 0.045 }],
  back: [{ f: 990, f2: 660, dur: 0.09, vol: 0.04, type: 'triangle' }],
  error: [{ f: 240, dur: 0.07, vol: 0.06, type: 'triangle' }, { f: 200, at: 0.09, dur: 0.1, vol: 0.06, type: 'triangle' }],
  success: [523.25, 659.25, 783.99, 1046.5].map((f, i) => ({ f, at: i * 0.075, dur: i === 3 ? 0.32 : 0.12, vol: 0.045 })),
}
const BUZZ = { select: 8, next: 10, error: [20, 40, 20], success: [12, 60, 18] } // phones that can vibrate (Android)

/** play('tap' | 'select' | 'next' | 'back' | 'error' | 'success') */
export function play(name) {
  if (!soundOn() || !SOUNDS[name]) return
  try {
    const c = audio()
    if (c) SOUNDS[name].forEach((n) => note(c, n))
    if (BUZZ[name] && navigator.vibrate) navigator.vibrate(BUZZ[name])
  } catch { /* sound is only a nice extra */ }
}

/** Every tap on a button on the page makes a soft click. A button (or a box around it) can ask for another
 *  sound with data-sound="next|back|select|error|success", or none with data-sound="none". */
export function listenForTaps(root = document) {
  const onClick = (e) => {
    const el = e.target.closest?.('button, a[href], [role=radio], [role=tab], [role=switch], [role=option], input[type=checkbox], input[type=radio]')
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return
    const want = el.closest('[data-sound]')?.getAttribute('data-sound')
    if (want === 'none') return
    play(want || (el.matches('[role=radio], [role=tab], [role=option], [role=switch], input') ? 'select' : 'tap'))
  }
  root.addEventListener('click', onClick, true)
  return () => root.removeEventListener('click', onClick, true)
}
