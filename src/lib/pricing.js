// One place for prices, so the screens and the receipt always agree.
// The database computes the same total again when a booking is saved (see supabase/schema-2.sql).
export const DELIVERY_FEE = 10
export const DEPOSIT = 200
export const DEPOSIT_INSURED = 50
export const LOYALTY_EVERY = 5 // every 5th rental day is free
export const LATE_FEE = 25

export const DAY = 864e5

export function rentalDays(start, end) {
  return Math.max(1, Math.ceil((new Date(end) - new Date(start)) / DAY - 1e-6))
}

/** Monthly price of a car (set in the car form), or 0. area: 'city' | 'outside' */
export const monthPrice = (specs, area) => +((area === 'outside' ? specs?.monthOut || specs?.monthIn : specs?.monthIn || specs?.monthOut) || 0)
export const isMonthly = (specs) => !!monthPrice(specs)
export const MIN_MONTH = 28 // shortest month: 3 Feb to 3 Mar
/** The price to show for a car: by the month when it has a monthly price, else by the day. Use t(unit). */
export const priceOf = (car) => (isMonthly(car.specs) ? { amount: monthPrice(car.specs), unit: '/month' } : { amount: car.pricePerDay, unit: '/day' })

/** One month of a car, to compare prices in Search and Home: its monthly price, or 30 days of its daily price */
export const monthCost = (car) => monthPrice(car.specs) || car.pricePerDay * 30

/** Rent for the days. A car with a monthly price is rented by the month: up to 31 days = one month,
    extra days after that use the day price but never cost more than one more month. Same rule: rent_price in supabase/schema-9.sql */
export function rentFor({ pricePerDay, days, specs, area }) {
  if (!isMonthly(specs) || days <= 0) return days * pricePerDay
  const m = monthPrice(specs, area), months = Math.max(1, Math.floor(days / 30))
  return months * m + Math.min(Math.max(0, days - months * 31) * pricePerDay, m)
}

/** promo: { kind: 'percent' | 'free_day', value } */
export function priceBooking({ pricePerDay, days, extras = [], chosen = [], delivery = false, promo = null, freeDay = false, specs, area }) {
  const rent = rentFor({ pricePerDay, days, specs, area })
  const extrasTotal = extras
    .filter((e) => chosen.includes(e.id))
    .reduce((t, e) => t + (e.per === 'day' ? e.price * days : e.price), 0)
  const deliveryFee = delivery ? DELIVERY_FEE : 0
  const free = freeDay ? pricePerDay : 0
  const sub = rent + extrasTotal + deliveryFee - free
  let discount = 0
  if (promo?.kind === 'percent') discount = Math.round((sub * promo.value) / 100)
  if (promo?.kind === 'free_day') discount = Math.min(pricePerDay * promo.value, sub)
  return {
    rent,
    extrasTotal,
    deliveryFee,
    free,
    discount,
    total: Math.max(0, sub - discount),
    deposit: chosen.includes('ins') ? DEPOSIT_INSURED : DEPOSIT,
  }
}

/** Loyalty from the customer's bookings: every 5th rented day is free. */
export function loyalty(bookings) {
  const done = bookings.filter((b) => b.status === 'completed')
  const days = done.reduce((t, b) => t + rentalDays(b.startsAt, b.endsAt), 0)
  const used = bookings.filter((b) => b.freeDay && b.status !== 'cancelled').length
  const earned = Math.floor(days / LOYALTY_EVERY)
  return { days, stamps: days % LOYALTY_EVERY, left: LOYALTY_EVERY - (days % LOYALTY_EVERY), freeDays: Math.max(0, earned - used) }
}

/** Is a promo code usable for this booking? Returns an error message key or null. */
export function promoProblem(promo, { occasion, days, firstRental }) {
  if (!promo || !promo.active) return "That code isn't valid."
  if (promo.validUntil && new Date(promo.validUntil) < new Date()) return 'That code has ended.'
  if (promo.occasion && promo.occasion !== occasion) return 'This code is only for {occasion} bookings.'
  if (promo.minDays && days < promo.minDays) return 'This code needs at least {n} days.'
  if (promo.firstOnly && !firstRental) return 'This code is for your first rental only.'
  return null
}

export const bookingCode = (id) => '#SRM-' + String(id).padStart(4, '0')
