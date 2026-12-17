// src/lib/supabase.js – one place for every call the app makes to Supabase
import { createClient } from '@supabase/supabase-js'
const imageCompression = (...a) => import('browser-image-compression').then((m) => m.default(...a)) // downloaded only when a photo is sent
import { appUrl } from './asset'

// These two values come from Supabase → Project Settings → API.
// The anon key is safe in the browser because the database rules (RLS) protect the data.
// NEVER put the service_role key in this app.
// Without a .env file the app runs in demo mode (fake data) and this stays null.
export const supabase = import.meta.env.VITE_SUPABASE_URL
  ? createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
  : null

// ── Login ──────────────────────────────────────────────
// `next` = the screen to come back to after Google (Home, or the booking they started)
export const signInWithGoogle = (next = '/home') =>
  supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl(next), queryParams: { prompt: 'select_account' } } })

// The email has a 6-digit code (needs {{ .Token }} in the Supabase email template) and a link back to this app.
export const sendEmailCode = (email) =>
  supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: appUrl('/home') } })
export const verifyEmailCode = (email, token) => supabase.auth.verifyOtp({ email, token, type: 'email' })
export const signOut = () => supabase.auth.signOut()

// Phone number + a 6-digit SMS code. Works once Supabase → Authentication → Sign In / Providers → Phone is on
// (with an SMS provider such as Twilio). Until then the login screen shows Google only.
export const sendPhoneCode = (phone) => supabase.auth.signInWithOtp({ phone })
export const verifyPhoneCode = (phone, token) => supabase.auth.verifyOtp({ phone, token, type: 'sms' })
export async function phoneLoginOn() {
  try {
    const r = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY } })
    return !!(await r.json()).external?.phone
  } catch { return false }
}

// ── Cars: budget range + filters (Budget & filters screen) ──
export async function getCars({ min = 0, max = 10000, occasion, gearbox, type } = {}) {
  let q = supabase.from('cars').select('*')
    .gte('price_per_day', min).lte('price_per_day', max)
    .neq('status', 'maintenance')
    .order('price_per_day')
  if (occasion && occasion !== 'Any') q = q.contains('occasions', [occasion])
  if (gearbox && gearbox !== 'Any') q = q.eq('gearbox', gearbox)
  if (type) q = q.eq('type', type)
  const { data, error } = await q
  if (error) throw error
  return data
}

// When a rented car comes back (the "Rented · back Mon 7 Dec, 10:00" label)
export async function getCarReturnTime(carId) {
  const { data } = await supabase.from('bookings')
    .select('ends_at').eq('car_id', carId).eq('status', 'active')
    .order('ends_at').limit(1).maybeSingle()
  return data?.ends_at ?? null
}

// ── Bookings ───────────────────────────────────────────
export async function createBooking({ carId, startsAt, endsAt, occasion, pickupPlace, delivery, pricePerDay }) {
  const { data: { user } } = await supabase.auth.getUser()
  const days = Math.ceil((new Date(endsAt) - new Date(startsAt)) / 86400000)
  const total = days * pricePerDay + (delivery ? 10 : 0)
  const { data, error } = await supabase.from('bookings').insert({
    customer_id: user.id, car_id: carId, starts_at: startsAt, ends_at: endsAt,
    occasion, pickup_place: pickupPlace, delivery, total
  }).select().single()
  // Error code 23P01 = the car is already booked for those dates
  if (error?.code === '23P01') throw new Error('This car is already booked for those dates.')
  if (error) throw error
  return data
}

export const myBookings = () =>
  supabase.from('bookings').select('*, cars(name, plate, photos)').order('starts_at', { ascending: false })

// Admin / staff: change status (approve, hand over, return, reject)
export const setBookingStatus = (id, status, extra = {}) =>
  supabase.from('bookings').update({ status, ...extra }).eq('id', id)

// ── Documents: ~300 KB (the card camera already made it that size), then upload. Always "pending" until staff check it. ──
export async function uploadDocument(file, kind) {   // kind: id_front | id_back | licence_front | licence_back
  const { data: { user } } = await supabase.auth.getUser()
  const small = file.size <= 400 * 1024 ? file : await imageCompression(file, { maxSizeMB: 0.3, maxWidthOrHeight: 1600, useWebWorker: true })
  // a new file name every time: files are never overwritten, so a photo the office approved can't be swapped (schema-12.sql)
  const path = `${user.id}/${kind}-${Date.now()}.jpg`
  const { data: old } = await supabase.from('documents').select('path').eq('customer_id', user.id).eq('kind', kind).maybeSingle()
  const { error } = await supabase.storage.from('documents').upload(path, small, { contentType: 'image/jpeg' })
  if (error) throw error
  const r = await supabase.from('documents').upsert({ customer_id: user.id, kind, path }, { onConflict: 'customer_id,kind' })
  if (r.error) { await supabase.storage.from('documents').remove([path]); throw r.error }
  if (old?.path && old.path !== path) await supabase.storage.from('documents').remove([old.path]) // the replaced photo is deleted
  return path
}

// Staff: view a private document for 5 minutes
export const documentUrl = async (path) =>
  (await supabase.storage.from('documents').createSignedUrl(path, 300)).data?.signedUrl

// ── Admin: monthly sales ───────────────────────────────
export const monthlySales = () => supabase.from('monthly_sales').select('*')

export const rentalsInMonth = (year, month) => {   // month: 1–12
  const from = new Date(Date.UTC(year, month - 1, 1)).toISOString()
  const to = new Date(Date.UTC(year, month, 1)).toISOString()
  return supabase.from('bookings')
    .select('id, starts_at, ends_at, total, occasion, status, cars(name, plate, price_per_day), profiles(full_name)')
    .gte('starts_at', from).lt('starts_at', to)
    .in('status', ['active', 'completed'])
    .order('starts_at')
}
