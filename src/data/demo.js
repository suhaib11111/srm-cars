// Demo backend: a small fake database kept in this browser (localStorage).
// Used when there is no .env file, so every screen can be tried before Supabase is set up.
// Same functions and shapes as ./real.js.
import { DAY, priceBooking, rentalDays } from '../lib/pricing'
import { splitName } from '../lib/brands'

const KEY = 'srm-demo-db-v12'
const SESSION = 'srm-demo-session'
const listeners = new Set()

const at = (days, hour = 10, min = 0) => {
  const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + days); d.setHours(hour, min, 0, 0)
  return d.toISOString()
}

// a few hours from now, on the hour
const soon = (h) => { const d = new Date(Date.now() + h * 3600e3); d.setMinutes(0, 0, 0); return d.toISOString() }

function seed() {
  const car = (id, name, plate, type, gearbox, seats, fuel, price, occasions, photo, status = 'available') =>
    ({ id, name, plate, type, gearbox, seats, fuel, price_per_day: price, status, occasions, photos: photo ? [`/cars/${photo}.webp`] : [], created_at: at(-200) })
  const cars = FLEET.map((c) => ({ ...car(...c), spin: [], specs: SPECS[c[0]] || {} }))
  const person = (id, full_name, phone, role = 'customer', email = '') =>
    ({ id, full_name, phone, email, role, language: 'en', blocked: false, on_shift: role !== 'customer', created_at: at(-120) })
  const profiles = [
    person('demo-user', 'Ahmed Karim', '+964 750 123 4567', 'owner', 'ahmed@example.com'),
    person('u-sara', 'Sara Mahmoud', '+964 751 220 8842'),
    person('u-karwan', 'Karwan Aziz', '+964 750 902 3381'),
    person('u-dilan', 'Dilan Hassan', '+964 750 448 2210'),
    person('u-rebin', 'Rebin Salar', '+964 770 315 1093'),
    person('u-lana', 'Lana Omar', '+964 751 774 6620'),
    person('s-shilan', 'Shilan Ali', '+964 750 600 1001', 'manager', 'shilan@example.com'),
    person('s-aram', 'Aram Bakr', '+964 750 600 1002', 'staff', 'aram@example.com'),
    person('s-zana', 'Zana Fuad', '+964 750 600 1003', 'driver', 'zana@example.com'),
  ]
  let n = 2040
  const bk = (customer_id, car_id, s, e, status, occasion = 'Self-drive', extra = {}) => {
    const c = cars.find((x) => x.id === car_id)
    const days = rentalDays(s, e)
    return {
      id: ++n, customer_id, car_id, starts_at: s, ends_at: e, occasion, pickup_place: 'Office', delivery: false, address: '',
      extras: [], promo_code: null, discount: 0, free_day: false, details: {}, total: days * c.price_per_day, deposit: 200, status,
      created_at: at(-3, 16, 20), confirmed_at: status !== 'pending' && status !== 'cancelled' ? at(-3, 16, 41) : null,
      handed_over_at: ['active', 'completed'].includes(status) ? s : null, returned_at: status === 'completed' ? e : null,
      fuel_out: null, km_out: null, fuel_in: null, km_in: null, damage_notes: '', extra_charges: 0, ...extra,
    }
  }
  const bookings = [
    bk('u-karwan', 4, at(-24, 10), at(-21, 10), 'completed'),
    bk('demo-user', 4, at(-24 + 40, 10), at(-24 + 43, 10), 'cancelled'),
    bk('demo-user', 4, at(-21, 10), at(-18, 10), 'completed', 'Self-drive', { km_out: 24310, km_in: 24690, fuel_out: 'Full', fuel_in: 'Full' }),
    bk('u-lana', 6, at(-12, 12), at(-11, 12), 'completed'),
    bk('demo-user', 2, at(-2, 15), soon(5), 'active', 'Self-drive', { km_out: 31240, fuel_out: 'Full' }),
    bk('demo-user', 1, at(8, 10), at(11, 10), 'pending', 'Wedding', { extras: ['deco'] }),
    bk('u-sara', 3, at(9, 18), at(12, 18), 'pending', 'Airport', { pickup_place: 'Erbil Airport' }),
    bk('demo-user', 3, at(21, 10), at(23, 10), 'confirmed', 'Self-drive', { delivery: true, address: 'Ankawa' }),
    bk('u-dilan', 5, at(16, 18), at(17, 18), 'pending', 'Wedding', { delivery: true, address: 'Ankawa' }),
    bk('u-karwan', 1, at(0, 10), at(3, 10), 'confirmed', 'Wedding'),
    bk('u-lana', 6, at(-1, 12), at(2, 12), 'active', 'Wedding', { km_out: 18800, fuel_out: 'Full' }),
    // walk-in rentals typed in at the staff desk (no app account)
    bk(null, 13, at(-3, 11), at(3, 18), 'active', 'Self-drive', { source: 'walkin', walkin_name: 'Hawre Jalal', walkin_phone: '0750 445 2211', walkin_lang: 'ku' }),
    bk(null, 11, at(-1, 9), at(12, 10), 'active', 'Self-drive', { source: 'walkin', walkin_name: 'Dara Kamal', walkin_phone: '0751 220 8890', walkin_lang: 'ar' }),
    bk(null, 7, at(-30, 10), at(-27, 10), 'completed', 'Self-drive', { source: 'walkin', walkin_name: 'Soran Aziz', walkin_phone: '0770 118 4402', walkin_lang: 'ku' }),
  ]
  bookings.forEach((b) => { b.total = priceBooking({ pricePerDay: cars.find((c) => c.id === b.car_id).price_per_day, days: rentalDays(b.starts_at, b.ends_at), extras: EXTRAS, chosen: b.extras, delivery: b.delivery }).total })
  return {
    cars, profiles, bookings,
    documents: [
      { customer_id: 'demo-user', kind: 'id_front', path: 'demo', verified: true, uploaded_at: at(-30) },
      { customer_id: 'demo-user', kind: 'id_back', path: 'demo', verified: true, uploaded_at: at(-30) },
      { customer_id: 'demo-user', kind: 'licence_front', path: 'demo', verified: true, uploaded_at: at(-30) },
      { customer_id: 'demo-user', kind: 'licence_back', path: 'demo', verified: true, uploaded_at: at(-30) },
      { customer_id: 'u-sara', kind: 'id_front', path: 'demo', verified: false, uploaded_at: at(-1) },
    ],
    saved: [{ customer_id: 'demo-user', car_id: 1 }, { customer_id: 'demo-user', car_id: 3 }, { customer_id: 'demo-user', car_id: 6 }],
    extras: EXTRAS,
    promos: [
      { code: 'WEDDING10', title: '10% off wedding cars', description: 'Any car booked for a wedding, decoration included', kind: 'percent', value: 10, occasion: 'Wedding', min_days: null, first_only: false, valid_until: at(35), active: true },
      { code: 'WEEKEND3', title: '3 days for the price of 2', description: 'Keep the car 3 days, pay for 2', kind: 'free_day', value: 1, occasion: null, min_days: 3, first_only: false, valid_until: null, active: true },
      { code: 'FIRST15', title: '15% off your first rental', description: 'For new customers only', kind: 'percent', value: 15, occasion: null, min_days: null, first_only: true, valid_until: null, active: false },
    ],
    extensions: [
      { id: 1, booking_id: 2051, days: 1, new_ends_at: at(3, 12), price: 120, status: 'pending', created_at: at(0, 9) },
    ],
    reviews: [
      { id: 1, booking_id: 2041, customer_id: 'u-karwan', car_id: 4, rating: 5, tags: ['Clean car', 'Smooth ride'], comment: 'Great for the mountains. Very clean.', hidden: false, reply: '', created_at: at(-20) },
      { id: 2, booking_id: 2044, customer_id: 'u-lana', car_id: 6, rating: 5, tags: ['Friendly staff', 'On time'], comment: 'The decoration was beautiful.', hidden: false, reply: 'Thank you Lana!', created_at: at(-10) },
    ],
    settings: { loyalty: true },
    reminders: [],
  }
}

// The sample fleet (same as supabase/seed-fleet.sql). Photos: the client's own
export const FLEET = [
  [1, 'Toyota Camry 2024', '12-A 4401', 'Sedan', 'Automatic', 5, 'Petrol', 45, ['Self-drive', 'Airport'], 'toyota-camry'],
  [2, 'Toyota Corolla 2025', '12-A 7720', 'Sedan', 'Automatic', 5, 'Hybrid', 35, ['Self-drive', 'Airport'], 'toyota-corolla'],
  [3, 'Hyundai Tucson 2023', '12-B 1180', 'SUV', 'Automatic', 5, 'Petrol', 60, ['Airport', 'Self-drive'], 'hyundai-tucson'],
  [4, 'Kia Sportage 2023', '12-B 3307', 'SUV', 'Automatic', 5, 'Petrol', 55, ['Self-drive'], 'kia-sportage'],
  [5, 'Mercedes-Benz E-Class 2022', '12-C 0909', 'Luxury', 'Automatic', 5, 'Petrol', 95, ['Wedding', 'With driver'], 'mercedes-e-class'],
  [6, 'Toyota Land Cruiser 2022', '12-C 5151', 'Luxury', 'Automatic', 7, 'Petrol', 120, ['Wedding', 'With driver'], 'toyota-land-cruiser'],
  [7, 'Mercedes-Benz S-Class 2023', '12-C 1010', 'Luxury', 'Automatic', 5, 'Petrol', 180, ['Wedding', 'With driver'], 'mercedes-s-class'],
  [8, 'Mercedes-Benz G-Class 2022', '12-C 6363', 'Luxury', 'Automatic', 5, 'Petrol', 250, ['Wedding'], 'mercedes-g-class'],
  [9, 'Lexus LX 600 2023', '12-D 6000', 'Luxury', 'Automatic', 7, 'Petrol', 200, ['Wedding', 'With driver'], 'lexus-lx'],
  [10, 'Lexus ES 350 2022', '12-D 3500', 'Sedan', 'Automatic', 5, 'Petrol', 85, ['Airport', 'Self-drive', 'Wedding'], 'lexus-es'],
  [11, 'Range Rover Vogue 2023', '12-E 1001', 'Luxury', 'Automatic', 5, 'Petrol', 220, ['Wedding', 'With driver'], 'range-rover'],
  [12, 'Range Rover Sport 2023', '12-E 2002', 'Luxury', 'Automatic', 5, 'Petrol', 170, ['Wedding'], 'range-rover-sport'],
  [13, 'BMW X5 2023', '12-F 5005', 'SUV', 'Automatic', 5, 'Petrol', 150, ['Self-drive'], 'bmw-x5'],
  [14, 'BMW 5 Series 2023', '12-F 5050', 'Sedan', 'Automatic', 5, 'Petrol', 110, ['Self-drive', 'Airport'], 'bmw-5-series'],
  [15, 'Nissan Patrol 2022', '12-G 6200', 'SUV', 'Automatic', 7, 'Petrol', 130, ['With driver', 'Airport'], 'nissan-patrol'],
  [16, 'Toyota Corolla 2021', '', 'Sedan', 'Automatic', 5, 'Petrol', 35, ['Self-drive', 'Airport'], 'toyota-corolla-2021'],
  [17, 'Nissan Patrol 2025', '', 'SUV', 'Automatic', 8, 'Petrol', 130, ['Self-drive', 'With driver', 'Airport'], 'nissan-patrol-2025'],
  [18, 'Hyundai Elantra 2020', '', 'Sedan', 'Automatic', 5, 'Petrol', 35, ['Self-drive'], 'hyundai-elantra-2020'],
  [19, 'Hyundai Elantra 2025', '', 'Sedan', 'Automatic', 5, 'Petrol', 35, ['Self-drive'], 'hyundai-elantra-2025'],
  [20, 'Nissan Sunny 2023', '', 'Sedan', 'Automatic', 5, 'Petrol', 35, ['Self-drive'], 'nissan-sunny'],
  [21, 'Hyundai Elantra 2024', '', 'Sedan', 'Automatic', 5, 'Petrol', 35, ['Self-drive'], 'hyundai-elantra-2024'],
  [22, 'Nissan Sunny 2025', '', 'Sedan', 'Automatic', 5, 'Petrol', 35, ['Self-drive'], 'nissan-sunny-2025'],
]

// horsepower, top speed (km/h), engine, monthly price in / outside the city ($) – shown on the car page
const SPECS = {
  1: { power: 203, topSpeed: 210, engine: '2.5L 4-cylinder' }, 2: { power: 121, topSpeed: 180, engine: '1.8L hybrid', monthIn: 550, monthOut: 650 },
  3: { power: 187, topSpeed: 200, engine: '2.5L 4-cylinder' }, 4: { power: 187, topSpeed: 200, engine: '2.5L 4-cylinder' },
  5: { power: 255, topSpeed: 250, engine: '2.0L turbo' }, 6: { power: 409, topSpeed: 210, engine: '3.5L twin-turbo V6', monthIn: 2200, monthOut: 2200 },
  7: { power: 429, topSpeed: 250, engine: '3.0L turbo inline-6' }, 8: { power: 577, topSpeed: 220, engine: '4.0L twin-turbo V8' },
  9: { power: 409, topSpeed: 210, engine: '3.5L twin-turbo V6' }, 10: { power: 302, topSpeed: 210, engine: '3.5L V6' },
  11: { power: 395, topSpeed: 242, engine: '3.0L turbo inline-6' }, 12: { power: 395, topSpeed: 242, engine: '3.0L turbo inline-6' },
  13: { power: 375, topSpeed: 250, engine: '3.0L turbo inline-6' }, 14: { power: 248, topSpeed: 250, engine: '2.0L turbo' },
  15: { power: 400, topSpeed: 210, engine: '5.6L V8' },
  16: { power: 139, engine: '1.8L petrol', monthIn: 550, monthOut: 650 }, 17: { power: 425, engine: '3.5L V6 turbo', monthIn: 3000, monthOut: 3500 },
  18: { power: 147, engine: '2.0L petrol', monthIn: 500, monthOut: 500 }, 19: { power: 147, engine: '2.0L petrol', monthIn: 550, monthOut: 550 },
  20: { power: 109, engine: '1.6L petrol', monthIn: 400, monthOut: 400 }, 21: { power: 147, engine: '2.0L petrol', monthIn: 550, monthOut: 550 },
  22: { power: 118, engine: '1.6L petrol', monthIn: 450, monthOut: 450 },
}
const spinCache = {} // 360° photos added in Admin during this visit (too big to keep in the browser)

const EXTRAS = [
  { id: 'deco', name: 'Wedding decoration', note: 'Ribbons + fresh flowers, ready at pick-up', price: 25, per: 'once', active: true },
  { id: 'seat', name: 'Child seat', note: 'For kids 1–4 years', price: 3, per: 'day', active: true },
  { id: 'driver', name: 'Extra driver', note: 'Add one more licensed driver', price: 5, per: 'day', active: true },
  { id: 'ins', name: 'Full insurance', note: 'Deposit drops from $200 to $50', price: 8, per: 'day', active: true },
]

let db
function load() {
  if (db) return db
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null') } catch { db = null }
  if (!db) { db = seed(); save() }
  return db
}
// another tab changed the demo data: read it again (so the staff page sees new accounts straight away)
window.addEventListener('storage', (e) => { if (e.key === KEY) db = null })
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* storage full or private mode */ } }
const wait = (v) => new Promise((r) => setTimeout(() => r(v), 120))
const clone = (v) => JSON.parse(JSON.stringify(v))

// ── shape helpers (same output as real.js) ──
export function carOut(c, bookings = load().bookings) {
  const active = bookings.filter((b) => b.car_id === c.id && b.status === 'active').sort((a, b) => a.ends_at.localeCompare(b.ends_at))[0]
  const reviews = load().reviews.filter((r) => r.car_id === c.id && !r.hidden)
  const n = splitName(c.name)
  return {
    id: c.id, name: c.name, model: n.full, modelOnly: n.model, year: n.year,
    brand: n.brand, plate: c.plate, type: c.type, gearbox: c.gearbox, seats: c.seats, fuel: c.fuel,
    pricePerDay: +c.price_per_day, status: c.status, occasions: c.occasions || [], photos: c.photos || [],
    spin: spinCache[c.id] || c.spin || [], specs: c.specs || {}, canSpin: true, removed: !!c.specs?.removed,
    back: active ? active.ends_at : null,
    rating: reviews.length ? Math.round((reviews.reduce((t, r) => t + r.rating, 0) / reviews.length) * 10) / 10 : null,
    reviewsCount: reviews.length,
  }
}
function profileOut(p) {
  return p && { id: p.id, fullName: p.full_name || '', phone: p.phone || '', email: p.email || '', language: p.language, role: p.role, blocked: p.blocked, onShift: !!p.on_shift, createdAt: p.created_at }
}
export function bookingOut(b) {
  const d = load()
  const c = d.cars.find((x) => x.id === b.car_id)
  const p = d.profiles.find((x) => x.id === b.customer_id)
  const ext = d.extensions.filter((e) => e.booking_id === b.id).sort((a, z) => z.created_at.localeCompare(a.created_at))[0]
  const rev = d.reviews.find((r) => r.booking_id === b.id)
  return {
    id: b.id, customerId: b.customer_id, carId: b.car_id, car: c ? carOut(c, d.bookings) : null,
    customer: b.source === 'walkin'
      ? { id: b.customer_id || null, name: b.walkin_name || p?.full_name || '', phone: b.walkin_phone || p?.phone || '', lang: p?.language || b.walkin_lang || 'ku', walkin: true }
      : p ? { id: p.id, name: p.full_name, phone: p.phone, lang: p.language || 'en' } : null,
    source: b.source || 'app', walkin: b.source === 'walkin', hasApp: !!b.customer_id, remindedAt: b.reminded_at || null,
    startsAt: b.starts_at, endsAt: b.ends_at, occasion: b.occasion, pickupPlace: b.pickup_place, delivery: b.delivery, address: b.address,
    extras: b.extras || [], promoCode: b.promo_code, discount: +b.discount || 0, freeDay: !!b.free_day, details: b.details || {},
    total: +b.total, deposit: +b.deposit, status: b.status, createdAt: b.created_at, confirmedAt: b.confirmed_at,
    handedOverAt: b.handed_over_at, returnedAt: b.returned_at, fuelOut: b.fuel_out, kmOut: b.km_out, fuelIn: b.fuel_in, kmIn: b.km_in,
    damageNotes: b.damage_notes || '', extraCharges: +b.extra_charges || 0,
    extension: ext ? { id: ext.id, days: ext.days, newEndsAt: ext.new_ends_at, price: +ext.price, status: ext.status, createdAt: ext.created_at } : null,
    review: rev ? { rating: rev.rating, tags: rev.tags, comment: rev.comment } : null,
  }
}
const promoOut = (p) => ({ code: p.code, title: p.title, description: p.description, kind: p.kind, value: +p.value, occasion: p.occasion, minDays: p.min_days, firstOnly: p.first_only, validUntil: p.valid_until, active: p.active })
const me = () => getSessionSync()?.user?.id

// ── Auth ──
function getSessionSync() { try { return JSON.parse(localStorage.getItem(SESSION) || 'null') } catch { return null } }
export const getSession = () => wait(getSessionSync())
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb) }
const emit = () => listeners.forEach((cb) => cb(getSessionSync()))
export const sendEmailCode = (email) => wait({ email })
export async function verifyEmailCode(email, code) {
  if (!/^\d{6}$/.test(code)) throw new Error('Wrong code. Check the email and try again.')
  const d = load()
  // Each email is its own account. A new email starts with no name or phone, so the app asks for them.
  // In demo mode new accounts are owners, so the staff app and admin can be tried too.
  let p = d.profiles.find((x) => x.email && x.email.toLowerCase() === email.toLowerCase())
  if (!p) {
    p = { id: 'u-' + Date.now().toString(36), full_name: '', phone: '', email, role: 'owner', language: 'en', blocked: false, on_shift: false, created_at: new Date().toISOString() }
    d.profiles.push(p); save()
  }
  localStorage.setItem(SESSION, JSON.stringify({ user: { id: p.id, email } })); emit()
  return wait(getSessionSync())
}
export async function signInWithGoogle() { return verifyEmailCode('google.demo@gmail.com', '000000') }
// Demo: any phone number + any 6 digits. The same number is the same account.
export const phoneLoginOn = () => wait(true)
export const sendPhoneCode = (phone) => wait({ phone })
export async function verifyPhoneCode(phone, code) {
  if (!/^\d{6}$/.test(code)) throw new Error('Wrong code. Check the SMS and try again.')
  const d = load(), digits = (x) => (x || '').replace(/\D/g, '').replace(/^0(?=7)/, '964')
  let p = d.profiles.find((x) => x.phone && digits(x.phone) === digits(phone))
  if (!p) {
    p = { id: 'u-' + Date.now().toString(36), full_name: '', phone, email: '', role: 'owner', language: 'en', blocked: false, on_shift: false, created_at: new Date().toISOString() }
    d.profiles.push(p); save()
  }
  localStorage.setItem(SESSION, JSON.stringify({ user: { id: p.id, phone } })); emit()
  return wait(getSessionSync())
}
export async function signOut() { localStorage.removeItem(SESSION); emit(); return wait(true) }
export async function getProfile() { return wait(profileOut(load().profiles.find((p) => p.id === me()))) }
export async function updateProfile(patch) {
  const p = load().profiles.find((x) => x.id === me()); if (!p) return null
  if ('fullName' in patch) p.full_name = patch.fullName
  if ('phone' in patch) p.phone = patch.phone
  if ('language' in patch) p.language = patch.language
  if ('onShift' in patch) p.on_shift = patch.onShift
  save(); return wait(profileOut(p))
}

// ── Cars ──
export const listCars = () => wait(load().cars.filter((c) => c.status !== 'maintenance' && !c.specs?.removed).map((c) => carOut(c)).sort((a, b) => a.pricePerDay - b.pricePerDay))
export const getCar = (id) => wait(clone(carOut(load().cars.find((c) => c.id === +id && !c.specs?.removed) || null) || null))
export async function carReviews(carId) {
  const d = load()
  return wait(d.reviews.filter((r) => r.car_id === +carId && !r.hidden).map((r) => ({ id: r.id, name: (d.profiles.find((p) => p.id === r.customer_id)?.full_name || '').split(' ')[0], rating: r.rating, tags: r.tags, comment: r.comment, reply: r.reply, createdAt: r.created_at })))
}
export const carBusy = (carId) => wait(load().bookings.filter((b) => b.car_id === +carId && ['pending', 'confirmed', 'active'].includes(b.status)).map((b) => ({ start: b.starts_at, end: b.ends_at })))
export const listExtras = () => wait(load().extras.filter((e) => e.active).map(clone))
export const listPromos = () => wait(load().promos.filter((p) => p.active).map(promoOut))
export async function findPromo(code) { const p = load().promos.find((x) => x.code === code.trim().toUpperCase()); return wait(p ? promoOut(p) : null) }
export const getSettings = () => wait(clone(load().settings))

// ── Saved ──
export const savedIds = () => wait(load().saved.filter((s) => s.customer_id === me()).map((s) => s.car_id))
export async function setSaved(carId, on) {
  const d = load(); d.saved = d.saved.filter((s) => !(s.customer_id === me() && s.car_id === carId))
  if (on) d.saved.push({ customer_id: me(), car_id: carId })
  save(); return wait(true)
}

// ── Bookings (customer) ──
export const myBookings = () => wait(load().bookings.filter((b) => b.customer_id === me()).sort((a, b) => b.starts_at.localeCompare(a.starts_at)).map(bookingOut))
export const getBooking = (id) => wait((() => { const b = load().bookings.find((x) => x.id === +id); return b ? bookingOut(b) : null })())
export async function createBooking(draft) {
  const d = load()
  const car = d.cars.find((c) => c.id === +draft.carId)
  const clash = d.bookings.some((b) => b.car_id === car.id && ['pending', 'confirmed', 'active'].includes(b.status) && b.starts_at < draft.endsAt && b.ends_at > draft.startsAt)
  if (clash) throw new Error('This car is already booked for those dates.')
  const promo = draft.promoCode ? d.promos.find((p) => p.code === draft.promoCode && p.active) : null
  const price = priceBooking({ pricePerDay: car.price_per_day, days: rentalDays(draft.startsAt, draft.endsAt), extras: d.extras, chosen: draft.extras, delivery: draft.delivery, promo: promo && promoOut(promo), freeDay: draft.freeDay, specs: car.specs, area: draft.details?.area })
  const b = {
    id: Math.max(...d.bookings.map((x) => x.id)) + 1, customer_id: me(), car_id: car.id, starts_at: draft.startsAt, ends_at: draft.endsAt,
    occasion: draft.occasion || 'Self-drive', pickup_place: draft.delivery ? 'Delivery' : 'Office', delivery: !!draft.delivery, address: draft.address || '',
    extras: draft.extras || [], promo_code: promo ? promo.code : null, discount: price.discount, free_day: !!draft.freeDay, details: draft.details || {},
    total: price.total, deposit: price.deposit, status: 'pending', created_at: new Date().toISOString(), confirmed_at: null, handed_over_at: null, returned_at: null,
    fuel_out: null, km_out: null, fuel_in: null, km_in: null, damage_notes: '', extra_charges: 0,
  }
  d.bookings.push(b); save(); return wait(bookingOut(b))
}
export async function cancelBooking(id) { return setStatus(id, 'cancelled') }
export async function requestExtension(bookingId, days) {
  const d = load(); const b = d.bookings.find((x) => x.id === +bookingId); const c = d.cars.find((x) => x.id === b.car_id)
  const newEnd = new Date(new Date(b.ends_at).getTime() + days * DAY).toISOString()
  const clash = d.bookings.some((o) => o.id !== b.id && o.car_id === b.car_id && ['pending', 'confirmed', 'active'].includes(o.status) && o.starts_at < newEnd && o.ends_at > b.ends_at)
  if (clash) throw new Error('The car is booked by someone else on those days.')
  const extraPerDay = d.extras.filter((e) => b.extras.includes(e.id) && e.per === 'day').reduce((t, e) => t + e.price, 0)
  const ext = { id: Date.now(), booking_id: b.id, days, new_ends_at: newEnd, price: days * (c.price_per_day + extraPerDay), status: 'pending', created_at: new Date().toISOString() }
  d.extensions.push(ext); save(); return wait(bookingOut(b).extension)
}
export async function cancelExtension(id) { const d = load(); d.extensions = d.extensions.filter((e) => e.id !== id); save(); return wait(true) }
export async function submitReview(bookingId, { rating, tags, comment }) {
  const d = load(); const b = d.bookings.find((x) => x.id === +bookingId)
  d.reviews = d.reviews.filter((r) => r.booking_id !== b.id)
  d.reviews.push({ id: Date.now(), booking_id: b.id, customer_id: me(), car_id: b.car_id, rating, tags, comment, hidden: false, reply: '', created_at: new Date().toISOString() })
  save(); return wait(true)
}

// ── Documents: pending → verified / rejected by staff ──
const docState = (x) => x.status || (x.verified ? 'verified' : 'pending')
const docOut = (x) => ({
  kind: x.kind, status: docState(x), verified: docState(x) === 'verified', reason: x.reject_reason || '', uploadedAt: x.uploaded_at,
  verifiedAt: x.verified_at || null, customerId: x.customer_id || null, bookingId: x.booking_id || null, url: x.data_url || null,
})
export async function myDocuments() {
  const out = {}
  load().documents.filter((x) => x.customer_id === me()).forEach((x) => { out[x.kind] = docOut(x) })
  return wait(out)
}
// Demo keeps a small copy of the photo in this browser so staff can see it on the desk (the real app keeps it in Supabase)
async function smallCopy(file, type = 'image/jpeg', max = 900) {
  try {
    const img = await createImageBitmap(file)
    const k = Math.min(1, max / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL(type, 0.75)
  } catch { return null }
}
export async function uploadDocument(file, kind) {
  const url = await smallCopy(file)
  const d = load(); d.documents = d.documents.filter((x) => !(x.customer_id === me() && x.kind === kind))
  d.documents.push({ customer_id: me(), kind, path: 'demo/' + kind, data_url: url, status: 'pending', verified: false, uploaded_at: new Date().toISOString() })
  let ok = true; try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { ok = false }
  if (!ok) { d.documents.at(-1).data_url = null; save() } // browser storage full: keep the record without the picture
  return wait(true)
}
export async function removeDocument(kind) {
  const d = load()
  const x = d.documents.find((y) => y.customer_id === me() && y.kind === kind)
  if (x?.status === 'verified') throw new Error('The office already checked this photo. Take a new one to replace it.')
  d.documents = d.documents.filter((y) => y !== x)
  save(); return wait(true)
}
export async function customerDocs(customerId) { return wait(load().documents.filter((x) => x.customer_id === customerId).map(docOut)) }
export async function bookingDocs(bookingId) { return wait(load().documents.filter((x) => x.booking_id === +bookingId).map(docOut)) }
const isDesk = () => ['staff', 'manager', 'owner'].includes(load().profiles.find((p) => p.id === me())?.role)
export async function reviewDocs(customerId, approve, reason = null, kinds = null) {
  if (!isDesk()) throw new Error('Only staff can check documents.')
  if (!approve && !reason?.trim()) throw new Error('Write why the photos are rejected.')
  const now = new Date().toISOString()
  load().documents.forEach((x) => {
    if (x.customer_id !== customerId || (kinds && !kinds.includes(x.kind))) return
    Object.assign(x, { status: approve ? 'verified' : 'rejected', verified: approve, reject_reason: approve ? null : reason.trim(), verified_by: me(), verified_at: now })
  })
  save()
  if (!approve) await sendNotice({ customerId, kind: 'docs_rejected', data: { reason: reason.trim(), kinds } })
  return wait(true)
}
export const verifyDocs = (customerId) => reviewDocs(customerId, true)
export async function verificationList() {
  const d = load()
  return wait({ docs: d.documents.filter((x) => x.customer_id).map(docOut).sort((a, z) => String(z.uploadedAt).localeCompare(String(a.uploadedAt))), people: d.profiles.map(profileOut) })
}
export async function deskSaveDocs({ customerId = null, bookingId = null, photos }) {
  const d = load(), now = new Date().toISOString()
  for (const [kind, blob] of Object.entries(photos)) {
    d.documents = d.documents.filter((x) => !(customerId ? x.customer_id === customerId && x.kind === kind : x.booking_id === +bookingId && x.kind === kind))
    d.documents.push({ customer_id: customerId, booking_id: customerId ? null : +bookingId, kind, path: 'demo/desk', data_url: await smallCopy(blob), status: 'verified', verified: true, verified_by: me(), verified_at: now, uploaded_at: now })
  }
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { d.documents.forEach((x) => { if (x.path === 'demo/desk') x.data_url = null }); save() }
  return wait(true)
}

// ── Contracts: the PDFs live in this browser (IndexedDB), the list in the demo data ──
function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('srm-demo-files', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('files')
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
  })
}
// stored as plain bytes: some browsers can't keep a Blob in IndexedDB
async function filePut(key, blob) { const bytes = await blob.arrayBuffer(); const x = await idb(); await new Promise((ok, no) => { const tx = x.transaction('files', 'readwrite'); tx.objectStore('files').put(bytes, key); tx.oncomplete = ok; tx.onerror = () => no(tx.error) }) }
async function fileGet(key) { const x = await idb(); return new Promise((ok, no) => { const r = x.transaction('files').objectStore('files').get(key); r.onsuccess = () => ok(r.result ? new Blob([r.result], { type: 'application/pdf' }) : null); r.onerror = () => no(r.error) }) }
const lists = () => { const d = load(); d.templates ||= []; d.contracts ||= []; return d }
const tplOut = (x) => x && ({ id: x.id, version: x.version, title: x.title, path: x.path, pages: x.pages, active: x.active, createdAt: x.created_at })
const contractOut = (x) => ({ id: x.id, bookingId: x.booking_id, version: x.version, kind: x.kind, templateVersion: x.template_version, path: x.pdf_path, signedAt: x.signed_at, staffName: x.staff_name })
export async function contractTemplates() { return wait(lists().templates.slice().sort((a, z) => z.version - a.version).map(tplOut)) }
export async function activeContract() { return wait(tplOut(lists().templates.find((x) => x.active) || null)) }
export async function addContractTemplate({ title, bytes, pages, makeActive }) {
  const d = lists(), path = `templates/${Date.now()}.pdf`
  await filePut(path, new Blob([bytes], { type: 'application/pdf' }))
  const row = { id: Math.max(0, ...d.templates.map((x) => x.id)) + 1, version: Math.max(0, ...d.templates.map((x) => x.version)) + 1, title, path, pages, active: false, created_at: new Date().toISOString() }
  d.templates.push(row); save()
  if (makeActive) await setActiveContract(row.id)
  return tplOut(row)
}
export async function setActiveContract(id) { lists().templates.forEach((x) => { x.active = x.id === id }); save(); return wait(true) }
export async function bookingContracts(bookingId) { return wait(lists().contracts.filter((x) => x.booking_id === +bookingId).sort((a, z) => z.version - a.version).map(contractOut)) }
export async function saveContract(bookingId, bytes, { kind = 'signed', templateVersion = null } = {}) {
  const d = lists(), path = `${bookingId}/${kind}-${Date.now()}.pdf`
  await filePut(path, new Blob([bytes], { type: 'application/pdf' }))
  const p = d.profiles.find((x) => x.id === me())
  const row = {
    id: Math.max(0, ...d.contracts.map((x) => x.id)) + 1, booking_id: +bookingId, kind, template_version: templateVersion, pdf_path: path,
    version: Math.max(0, ...d.contracts.filter((x) => x.booking_id === +bookingId).map((x) => x.version)) + 1,
    signed_at: new Date().toISOString(), signed_by_staff: me(), staff_name: p?.full_name || p?.email || '',
  }
  d.contracts.push(row); save()
  return contractOut(row)
}
export async function contractFile(path) { const b = await fileGet(path); if (!b) throw new Error('This file is not in this browser (demo).'); return b }
export async function contractLink(path) { return URL.createObjectURL(await contractFile(path)) }
export async function setHandoverInfo(id, { fuelOut, kmOut }) { Object.assign(load().bookings.find((x) => x.id === +id), { fuel_out: fuelOut || null, km_out: kmOut ?? null }); save(); return wait(true) }

// ── Staff ──
export async function allBookings() { return wait(load().bookings.map(bookingOut).sort((a, b) => b.startsAt.localeCompare(a.startsAt))) }
export async function setStatus(id, status, extra = {}) {
  const b = load().bookings.find((x) => x.id === +id); if (!b) return null
  const now = new Date().toISOString()
  b.status = status
  if (status === 'confirmed') b.confirmed_at = now
  if (status === 'active') b.handed_over_at = now
  if (status === 'completed') b.returned_at = now
  Object.assign(b, extra)
  const car = load().cars.find((c) => c.id === b.car_id)
  if (status === 'active') car.status = 'rented'
  if (status === 'completed' && car.status === 'rented') car.status = 'available'
  save(); return wait(bookingOut(b))
}
// Walk-in rental from the staff desk (same rules as the database: no double booking)
export async function rentOut({ carId, customerId, name, phone, lang, endsAt, total, note }) {
  const d = load(); const car = d.cars.find((c) => c.id === +carId)
  const who = customerId ? d.profiles.find((x) => x.id === customerId) : null
  name = name?.trim() || who?.full_name || ''; phone = phone?.trim() || who?.phone || ''; lang = lang || who?.language || 'ku'
  if (!car || car.status === 'maintenance') throw new Error('This car is not available.')
  if (!name?.trim() || !phone?.trim()) throw new Error('Add the name and phone number.')
  const now = new Date(), end = new Date(endsAt)
  if (end - now < 30 * 60e3) throw new Error('Pick a return time later than now.')
  const clash = d.bookings.some((b) => b.car_id === car.id && ['pending', 'confirmed', 'active'].includes(b.status) && new Date(b.starts_at) < end && new Date(b.ends_at) > now)
  if (clash) throw new Error('This car is already booked for those dates.')
  const b = {
    id: Math.max(0, ...d.bookings.map((x) => x.id)) + 1, customer_id: who?.id || null, car_id: car.id, starts_at: now.toISOString(), ends_at: end.toISOString(),
    occasion: 'Self-drive', pickup_place: 'Office', delivery: false, address: '', extras: [], promo_code: null, discount: 0, free_day: false, details: {},
    total: total ?? rentalDays(now, end) * car.price_per_day, deposit: 200, status: 'active', created_at: now.toISOString(), confirmed_at: now.toISOString(),
    handed_over_at: now.toISOString(), returned_at: null, fuel_out: null, km_out: null, fuel_in: null, km_in: null, damage_notes: note || '', extra_charges: 0,
    source: 'walkin', walkin_name: name.trim(), walkin_phone: phone.trim(), walkin_lang: lang || 'ku', reminded_at: null,
  }
  d.bookings.push(b); car.status = 'rented'; save()
  return wait(bookingOut(b))
}
export async function markReminded(id) { load().bookings.find((x) => x.id === +id).reminded_at = new Date().toISOString(); save(); return wait(true) }
export const quickReturn = (id) => setStatus(id, 'completed')

// ── In-app messages from the office ──
const notices = () => { const d = load(); d.notices ||= []; return d.notices }
export async function sendNotice({ customerId, bookingId = null, kind = 'message', data = {}, title = null, body = null }) {
  const list = notices()
  const id = list.length + 1
  list.push({ id, customer_id: customerId, booking_id: bookingId, kind, data, title, body, created_at: new Date().toISOString(), read_at: null })
  save(); return wait(id)
}
export async function myNotices() { return wait(notices().filter((n) => n.customer_id === me()).sort((a, z) => z.created_at.localeCompare(a.created_at)).map(clone)) }
export async function markNoticesRead() { notices().forEach((n) => { if (n.customer_id === me() && !n.read_at) n.read_at = new Date().toISOString() }); save(); return wait(true) }
export const handOver = (id, { fuelOut, kmOut, damageNotes }) => setStatus(id, 'active', { fuel_out: fuelOut, km_out: kmOut, damage_notes: damageNotes || '' })
export const closeReturn = (id, { fuelIn, kmIn, extraCharges, damageNotes }) => setStatus(id, 'completed', { fuel_in: fuelIn, km_in: kmIn, extra_charges: extraCharges, damage_notes: damageNotes || '' })

// ── Admin ──
export async function adminCars() { return wait(load().cars.map((c) => carOut(c)).sort((a, b) => a.name.localeCompare(b.name))) }
export async function saveCar(car, pics = [], spinFiles = null) {
  const photos = []
  for (const p of pics) photos.push(p.path || (await smallCopy(p.file, 'image/webp', 640)) || p.url)
  const d = load()
  const row = { name: car.name, plate: car.plate, type: car.type, gearbox: car.gearbox, seats: +car.seats, fuel: car.fuel, price_per_day: +car.pricePerDay, photos, occasions: car.occasions || [], specs: car.specs || {} }
  let id = car.id
  if (id) Object.assign(d.cars.find((c) => c.id === id), row)
  else { id = Math.max(...d.cars.map((c) => c.id)) + 1; d.cars.push({ id, status: 'available', spin: [], created_at: new Date().toISOString(), ...row }) }
  if (spinFiles) spinCache[id] = spinFiles.map((f) => URL.createObjectURL(f))
  save(); return wait(true)
}
export async function patchCar(id, { status, specs }) {
  const c = load().cars.find((x) => x.id === id)
  if (c.status === 'rented') throw new Error('This car is rented out right now. Mark it as returned first.')
  Object.assign(c, { status }, specs ? { specs } : {}); save(); return wait(true)
}
export async function people() { return wait(load().profiles.map(profileOut)) }
export async function setBlocked(id, blocked) { load().profiles.find((p) => p.id === id).blocked = blocked; save(); return wait(true) }
export async function setRole(id, role) { load().profiles.find((p) => p.id === id).role = role; save(); return wait(true) }
export async function findPerson(email) { return wait(profileOut(load().profiles.find((p) => p.email?.toLowerCase() === email.trim().toLowerCase())) || null) }
export async function allDocuments() { return wait(load().documents.filter((x) => x.customer_id).map(docOut)) }
export async function extensions() {
  const d = load()
  return wait(d.extensions.map((e) => ({ id: e.id, days: e.days, newEndsAt: e.new_ends_at, price: +e.price, status: e.status, createdAt: e.created_at, booking: bookingOut(d.bookings.find((b) => b.id === e.booking_id)) })))
}
export async function decideExtension(id, approve) {
  const d = load(); const e = d.extensions.find((x) => x.id === id); e.status = approve ? 'approved' : 'declined'
  if (approve) { const b = d.bookings.find((x) => x.id === e.booking_id); b.ends_at = e.new_ends_at; b.total = +b.total + +e.price }
  save(); return wait(true)
}
export async function allExtras() { return wait(load().extras.map(clone)) }
export async function saveExtra(id, patch) { Object.assign(load().extras.find((e) => e.id === id), patch); save(); return wait(true) }
export async function allPromos() { return wait(load().promos.map(promoOut)) }
export async function savePromo(p) {
  const d = load(); const row = { code: p.code.toUpperCase(), title: p.title, description: p.description || '', kind: p.kind, value: +p.value, occasion: p.occasion || null, min_days: p.minDays || null, first_only: !!p.firstOnly, valid_until: p.validUntil || null, active: p.active !== false }
  const i = d.promos.findIndex((x) => x.code === row.code); if (i >= 0) d.promos[i] = row; else d.promos.push(row)
  save(); return wait(true)
}
export async function setSetting(key, value) { load().settings[key] = value; save(); return wait(true) }
export async function allReviews() {
  const d = load()
  return wait(d.reviews.map((r) => ({ id: r.id, rating: r.rating, tags: r.tags, comment: r.comment, hidden: r.hidden, reply: r.reply, createdAt: r.created_at, name: d.profiles.find((p) => p.id === r.customer_id)?.full_name || '', car: d.cars.find((c) => c.id === r.car_id)?.name || '' })))
}
export async function updateReview(id, patch) { Object.assign(load().reviews.find((r) => r.id === id), patch); save(); return wait(true) }
export async function sentReminders() { return wait(load().reminders.map(clone)) }
export async function logReminder(bookingId, kind) { const d = load(); if (!d.reminders.some((r) => r.booking_id === bookingId && r.kind === kind)) d.reminders.push({ booking_id: bookingId, kind, sent_at: new Date().toISOString() }); save(); return wait(true) }

export function resetDemo() { localStorage.removeItem(KEY); db = null; load() }

// ── Staff page sign-in + owner password (demo: any email + any 6+ letter password; the owner password is 123456) ──
export async function signInWithPassword(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email?.trim() || '') || (password || '').length < 6) throw new Error('Wrong email or password.')
  const d = load()
  let p = d.profiles.find((x) => x.email && x.email.toLowerCase() === email.trim().toLowerCase())
  if (!p) { // a new email on the staff page is an office (staff) account
    p = { id: 'u-' + Date.now().toString(36), full_name: 'Office iPad', phone: '+964 750 000 0000', email: email.trim(), role: 'staff', language: 'en', blocked: false, on_shift: true, created_at: new Date().toISOString() }
    d.profiles.push(p); save()
  }
  localStorage.setItem(SESSION, JSON.stringify({ user: { id: p.id, email: email.trim() } })); emit()
  return wait(true)
}
export async function setMyPassword(password) { if ((password || '').length < 6) throw new Error('Use at least 6 characters.'); return wait(true) }
const ownerPw = () => load().settings.ownerPw || '123456'
export async function ownerStatus() {
  const u = (load().settings.ownerUnlocks || {})[me()]
  return wait({ hasPassword: true, until: u && new Date(u) > new Date() ? u : null })
}
export async function ownerUnlock(password) {
  if (password !== ownerPw()) throw new Error('Wrong owner password.')
  const d = load(); d.settings.ownerUnlocks ||= {}
  const until = new Date(Date.now() + 4 * 3600e3).toISOString()
  d.settings.ownerUnlocks[me()] = until; save()
  return wait(until)
}
export async function ownerLock() { const d = load(); if (d.settings.ownerUnlocks) delete d.settings.ownerUnlocks[me()]; save(); return wait(true) }
export async function setOwnerPassword(next) { if ((next || '').length < 6) throw new Error('Use at least 6 characters.'); load().settings.ownerPw = next; save(); return wait(true) }

// ── Phone notifications: the demo has no server, so a test is shown by the phone itself ──
export const savePush = () => wait(true)
export const deletePush = () => wait(true)
export const pushTest = () => wait({ sent: 1 })
export const pushNotice = () => wait(true)
