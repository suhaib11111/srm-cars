// Contracts: the {blanks} a Word template can use, the PDF file name, and dates in Erbil time.
// Small on purpose (no Word code here): the Contracts page and the signing sheet load it straight away.

const ERBIL = 'Asia/Baghdad'
const fmt = (o) => new Intl.DateTimeFormat('en-US', { timeZone: ERBIL, ...o })
const STAMP = fmt({ day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
const DAY = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const CLOCK = fmt({ hour: 'numeric', minute: '2-digit', hour12: true })
const parts = (f, d) => Object.fromEntries(f.formatToParts(new Date(d)).map((x) => [x.type, x.value]))

/** "5 Dec 2026, 9:52 AM" (Erbil time) */
export function stamp(d) {
  if (!d) return '—'
  const p = parts(STAMP, d)
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${(p.dayPeriod || '').toUpperCase()}`
}
/** "5 Dec 2026" */
export function dayOnly(d) { if (!d) return '—'; const p = parts(DAY, d); return `${p.day} ${p.month} ${p.year}` }
/** "9:52 AM" */
export function clockOnly(d) { if (!d) return '—'; const p = parts(CLOCK, d); return `${p.hour}:${p.minute} ${(p.dayPeriod || '').toUpperCase()}` }
/** "5Dec" for file names */
const shortDay = (d) => { const p = parts(DAY, d); return `${p.day}${p.month}` }

const usd = (n) => (n === null || n === undefined || n === '' ? '' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }))
const days = (a, b) => (a && b ? String(Math.max(1, Math.ceil((new Date(b) - new Date(a)) / 86400e3 - 1e-6))) : '')

/**
 * The blanks the app fills in by itself. Any other {blank} in a Word template is typed by the staff at hand-over.
 * info: { contractNo, code, customerName, customerPhone, customerNo, car, plate, startsAt, endsAt, price, deposit, addons,
 *         fuelOut, kmOut, staffName, signedAt }
 * optional: an empty value is written as "—" instead of stopping the signing.
 */
export const BLANKS = [
  { key: 'contract_no', label: 'Contract number', get: (i) => i.contractNo },
  { key: 'booking_no', label: 'Booking number', get: (i) => i.code },
  { key: 'date', label: 'Date of signing', get: (i) => dayOnly(i.signedAt || new Date()) },
  { key: 'customer_name', label: 'Customer name', get: (i) => i.customerName },
  { key: 'customer_phone', label: 'Customer phone', get: (i) => i.customerPhone },
  { key: 'customer_id', label: 'Customer ID (CUS-…)', get: (i) => i.customerNo, optional: true },
  { key: 'car', label: 'Car', get: (i) => i.car },
  { key: 'plate', label: 'Plate', get: (i) => i.plate },
  { key: 'pickup', label: 'Pick-up date and time', get: (i) => i.startsAt && stamp(i.startsAt) },
  { key: 'pickup_date', label: 'Pick-up date', get: (i) => i.startsAt && dayOnly(i.startsAt) },
  { key: 'pickup_time', label: 'Pick-up time', get: (i) => i.startsAt && clockOnly(i.startsAt) },
  { key: 'return', label: 'Return date and time', get: (i) => i.endsAt && stamp(i.endsAt) },
  { key: 'return_date', label: 'Return date', get: (i) => i.endsAt && dayOnly(i.endsAt) },
  { key: 'return_time', label: 'Return time', get: (i) => i.endsAt && clockOnly(i.endsAt) },
  { key: 'days', label: 'Number of days', get: (i) => days(i.startsAt, i.endsAt) },
  { key: 'price', label: 'Price', get: (i) => usd(i.price) },
  { key: 'deposit', label: 'Deposit', get: (i) => usd(i.deposit) },
  { key: 'extras', label: 'Add-ons', get: (i) => i.addons, optional: true },
  { key: 'fuel_out', label: 'Fuel when the car leaves', get: (i) => i.fuelOut },
  { key: 'km_out', label: 'Km when the car leaves', get: (i) => (i.kmOut || i.kmOut === 0 ? `${Number(i.kmOut).toLocaleString('en-US')} km` : '') },
  { key: 'staff_name', label: 'Staff member', get: (i) => i.staffName },
]
const KNOWN = Object.fromEntries(BLANKS.map((b) => [b.key, b]))

/** "{ Customer Name }" → "customer_name" */
export const blankKey = (tag) => String(tag || '').trim().toLowerCase().replace(/[\s-]+/g, '_')
export const isKnownBlank = (tag) => !!KNOWN[blankKey(tag)]
/** "national_id" → "National id" (the label staff see for a blank the app doesn't know) */
export const blankLabel = (tag) => KNOWN[blankKey(tag)]?.label || (blankKey(tag).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) || tag)

/**
 * Every blank of a template with its value.
 * typed: what the staff typed for blanks the app can't fill ({ tag: value }).
 * → { values: { tag: text }, missing: [tag] } – missing ones stop the signing.
 */
export function fillBlanks(tags, info, typed = {}) {
  const values = {}, missing = []
  for (const tag of tags || []) {
    const k = KNOWN[blankKey(tag)]
    const auto = k ? k.get(info) : ''
    const v = String((typed[tag] ?? '').trim() || (auto ?? '')).trim()
    if (v) values[tag] = v
    else if (k?.optional) values[tag] = '—'
    else { values[tag] = ''; missing.push(tag) }
  }
  return { values, missing }
}

/** SRM-2026-0148_Hawre-Aziz_Toyota-Land-Cruiser_5Dec.pdf (the same rule as contract_file_name in schema-13.sql) */
export function autoFileName({ no, customerName, carName, pickupAt }) {
  const clean = (s) => String(s || '').trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '')
  const car = String(carName || '').trim().replace(/\s+(19|20)\d\d$/, '')
  return [no, clean(customerName), clean(car), pickupAt ? shortDay(pickupAt) : ''].filter(Boolean).join('_') + '.pdf'
}
/** What staff type → a safe file name: letters, digits, - _ . and it ends in .pdf ('' when nothing is left) */
export function cleanFileName(name) {
  const v = String(name || '').trim().replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_.-]/gu, '').replace(/(\.pdf)+$/i, '')
  return v ? v.slice(0, 116) + '.pdf' : ''
}
