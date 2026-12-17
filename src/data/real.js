// Real backend: Supabase. Same functions and shapes as ./demo.js.
// Security lives in the database (supabase/schema.sql + schema-2.sql): prices are recomputed there,
// customers only see their own bookings, and roles can only be changed by managers.
import {
  supabase as sb, signInWithGoogle as googleLogin, sendEmailCode as sendCode, verifyEmailCode as verifyCode,
  signOut as logOut, uploadDocument as upload, documentUrl, sendPhoneCode as sendSms, verifyPhoneCode as verifySms, phoneLoginOn as smsOn,
} from '../lib/supabase'
const imageCompression = (...a) => import('browser-image-compression').then((m) => m.default(...a)) // downloaded only when a photo is sent
import { splitName } from '../lib/brands'

const friendly = (e) => {
  if (!e) return new Error('Something went wrong. Try again.')
  if (e.code === '23P01') return new Error('This car is already booked for those dates.')
  if (/staff_rent_out|function .* does not exist|schema cache/i.test(e.message)) return new Error('This needs a database update: run the newest supabase/schema-*.sql file in the Supabase SQL Editor.')
  if (e.code === '23505' && /plate/i.test(e.message)) return new Error('Another car already has this plate. Look in Removed too.')
  if (/rate limit/i.test(e.message)) return new Error('Too many tries. Wait a minute and try again.')
  if (/Failed to fetch|NetworkError/i.test(e.message)) return new Error('No internet connection. Try again.')
  return new Error(e.message)
}
const must = ({ data, error }) => { if (error) throw friendly(error); return data }
const uid = async () => (await sb.auth.getSession()).data.session?.user?.id

// ── shapes ──
// full URLs and the app's own /cars/ photos as they are; anything else is a file in the car-photos bucket
const photoUrl = (p) => (/^(https?:|\/)/.test(p) ? p : sb.storage.from('car-photos').getPublicUrl(p).data.publicUrl)
function carOut(c, back = {}, ratings = {}) {
  if (!c) return null
  const n = splitName(c.name)
  const r = ratings[c.id] || []
  return {
    id: c.id, name: c.name, model: n.full, modelOnly: n.model, year: n.year,
    brand: n.brand, plate: c.plate, type: c.type, gearbox: c.gearbox, seats: c.seats, fuel: c.fuel,
    pricePerDay: +c.price_per_day, status: c.status, occasions: c.occasions || [], photos: (c.photos || []).map(photoUrl),
    photoPaths: c.photos || [], back: back[c.id] || null,
    spin: (c.spin || []).map(photoUrl), spinPaths: c.spin || [], specs: c.specs || {}, canSpin: 'spin' in c, removed: !!c.specs?.removed,
    rating: r.length ? Math.round((r.reduce((t, x) => t + x, 0) / r.length) * 10) / 10 : null, reviewsCount: r.length,
  }
}
const profileOut = (p) => p && ({
  id: p.id, fullName: p.full_name || '', phone: p.phone || '', email: p.email || '', language: p.language,
  role: p.role, blocked: p.blocked, onShift: !!p.on_shift, createdAt: p.created_at,
})
const one = (x) => (Array.isArray(x) ? x[0] : x) || null
function bookingOut(b) {
  if (!b) return null
  const ext = (b.extensions || []).slice().sort((a, z) => z.created_at.localeCompare(a.created_at))[0]
  const rev = one(b.reviews)
  const p = one(b.profiles)
  return {
    id: b.id, customerId: b.customer_id, carId: b.car_id, car: carOut(one(b.cars)),
    // walk-in rentals (from the staff desk) have a name + phone instead of an app account
    // desk rentals: typed name + phone, and linked to the customer's account if they have the app
    customer: b.source === 'walkin'
      ? { id: b.customer_id || null, name: b.walkin_name || p?.full_name || '', phone: b.walkin_phone || p?.phone || '', lang: p?.language || b.walkin_lang || 'ku', walkin: true }
      : p ? { id: p.id, name: p.full_name || '', phone: p.phone || '', lang: p.language || 'en' } : null,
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
const promoOut = (p) => p && ({
  code: p.code, title: p.title, description: p.description, kind: p.kind, value: +p.value, occasion: p.occasion,
  minDays: p.min_days, firstOnly: p.first_only, validUntil: p.valid_until, active: p.active,
})
const BOOKING = '*, cars(*), profiles(id, full_name, phone, language), extensions(*), reviews(rating, tags, comment)'

async function carExtras() {
  const [back, rev] = await Promise.all([sb.rpc('car_returns'), sb.from('reviews').select('car_id, rating').eq('hidden', false)])
  const b = {}; (back.data || []).forEach((x) => { b[x.car_id] = x.back })
  const r = {}; (rev.data || []).forEach((x) => { (r[x.car_id] ||= []).push(x.rating) })
  return [b, r]
}

// ── Auth ──
export const getSession = async () => (await sb.auth.getSession()).data.session
export function onAuthChange(cb) {
  const { data } = sb.auth.onAuthStateChange((_event, session) => cb(session))
  return () => data.subscription.unsubscribe()
}
export async function sendEmailCode(email) { const { error } = await sendCode(email); if (error) throw friendly(error) }
export async function verifyEmailCode(email, code) {
  const { data, error } = await verifyCode(email, code)
  if (error) throw new Error(/expired/i.test(error.message) ? 'That code has expired. Send a new one.' : 'Wrong code. Check the email and try again.')
  return data.session
}
export const phoneLoginOn = () => smsOn()
export async function sendPhoneCode(phone) {
  const { error } = await sendSms(phone)
  if (error) throw /provider|unsupported|disabled/i.test(error.message) ? new Error('Sign-in with a phone number is not turned on yet. Use Google.')
    : /invalid/i.test(error.message) ? new Error('Enter a mobile number, like 0750 123 4567.') : friendly(error)
}
export async function verifyPhoneCode(phone, code) {
  const { data, error } = await verifySms(phone, code)
  if (error) throw new Error(/expired/i.test(error.message) ? 'That code has expired. Send a new one.' : 'Wrong code. Check the SMS and try again.')
  return data.session
}
// The browser now leaves for Google and comes back signed in on `next`, so the caller must not move on by itself
export async function signInWithGoogle(next) { const { error } = await googleLogin(next); if (error) throw friendly(error); return 'redirect' }
export const signOut = () => logOut()
export async function getProfile() {
  const id = await uid(); if (!id) return null
  return profileOut(must(await sb.from('profiles').select('*').eq('id', id).maybeSingle()))
}
export async function updateProfile(patch) {
  const row = {}
  if ('fullName' in patch) row.full_name = patch.fullName
  if ('phone' in patch) row.phone = patch.phone
  if ('language' in patch) row.language = patch.language
  if ('onShift' in patch) row.on_shift = patch.onShift
  return profileOut(must(await sb.from('profiles').update(row).eq('id', await uid()).select().single()))
}

// ── Cars ──
export async function listCars() {
  const [cars, [b, r]] = await Promise.all([sb.from('cars').select('*').neq('status', 'maintenance').order('price_per_day'), carExtras()])
  return must(cars).filter((c) => !c.specs?.removed).map((c) => carOut(c, b, r))
}
export async function getCar(id) {
  const [car, [b, r]] = await Promise.all([sb.from('cars').select('*').eq('id', id).maybeSingle(), carExtras()])
  const c = must(car)
  return c?.specs?.removed ? null : carOut(c, b, r) // taken off the menu
}
export async function carReviews(carId) {
  return must(await sb.from('reviews').select('*').eq('car_id', carId).eq('hidden', false).order('created_at', { ascending: false }))
    .map((r) => ({ id: r.id, name: r.author || '', rating: r.rating, tags: r.tags, comment: r.comment, reply: r.reply, createdAt: r.created_at }))
}
export async function carBusy(carId) {
  return must(await sb.rpc('car_busy', { p_car: +carId })).map((x) => ({ start: x.starts_at, end: x.ends_at }))
}
export async function listExtras() {
  return must(await sb.from('extras').select('*').eq('active', true).order('sort')).map((e) => ({ ...e, price: +e.price }))
}
export async function listPromos() { return must(await sb.from('promo_codes').select('*').eq('active', true)).map(promoOut) }
export async function findPromo(code) {
  return promoOut(must(await sb.from('promo_codes').select('*').eq('code', code.trim().toUpperCase()).maybeSingle()))
}
export async function getSettings() {
  const out = { loyalty: true }
  must(await sb.from('app_settings').select('*')).forEach((s) => { out[s.key] = s.value })
  return out
}

// ── Saved ──
export async function savedIds() { return must(await sb.from('saved_cars').select('car_id')).map((x) => x.car_id) }
export async function setSaved(carId, on) {
  if (on) must(await sb.from('saved_cars').upsert({ customer_id: await uid(), car_id: carId }))
  else must(await sb.from('saved_cars').delete().eq('car_id', carId).eq('customer_id', await uid()))
  return true
}

// ── Bookings (customer) ──
export async function myBookings() {
  return must(await sb.from('bookings').select(BOOKING).eq('customer_id', await uid()).order('starts_at', { ascending: false })).map(bookingOut)
}
export async function getBooking(id) { return bookingOut(must(await sb.from('bookings').select(BOOKING).eq('id', id).maybeSingle())) }
export async function createBooking(d) {
  const row = must(await sb.from('bookings').insert({
    customer_id: await uid(), car_id: +d.carId, starts_at: d.startsAt, ends_at: d.endsAt, occasion: d.occasion || 'Self-drive',
    pickup_place: d.delivery ? 'Delivery' : 'Office', delivery: !!d.delivery, address: d.address || null,
    extras: d.extras || [], promo_code: d.promoCode || null, free_day: !!d.freeDay, details: d.details || {}, total: 0, // the database sets the real total
  }).select('id').single())
  return getBooking(row.id)
}
export async function cancelBooking(id) {
  const rows = must(await sb.from('bookings').update({ status: 'cancelled' }).eq('id', id).select('id'))
  if (!rows.length) throw new Error('Something went wrong. Try again.') // not allowed any more, e.g. the office just confirmed it
  return getBooking(id)
}
export async function requestExtension(bookingId, days) {
  // new_ends_at and price are worked out by the database
  must(await sb.from('extensions').insert({ booking_id: +bookingId, days, new_ends_at: new Date().toISOString(), price: 0 }))
  return (await getBooking(bookingId)).extension
}
export async function cancelExtension(id) { must(await sb.from('extensions').delete().eq('id', id)); return true }
export async function submitReview(bookingId, { rating, tags, comment }) {
  const b = await getBooking(bookingId)
  must(await sb.from('reviews').upsert({ booking_id: b.id, customer_id: b.customerId, car_id: b.carId, rating, tags, comment }, { onConflict: 'booking_id' }))
  return true
}

// ── Documents: pending → verified / rejected by staff (schema-10.sql). select('*') so it still works before that file runs. ──
const docState = (x) => x.status || (x.verified ? 'verified' : 'pending')
const docOut = (x, url) => ({
  kind: x.kind, status: docState(x), verified: docState(x) === 'verified', reason: x.reject_reason || '',
  uploadedAt: x.uploaded_at, verifiedAt: x.verified_at || null, customerId: x.customer_id, bookingId: x.booking_id || null, ...(url !== undefined ? { url } : {}),
})
async function withUrls(rows) {
  if (!rows.length) return []
  const { data } = await sb.storage.from('documents').createSignedUrls(rows.map((x) => x.path), 600)
  return rows.map((x, i) => docOut(x, data?.[i]?.signedUrl || null))
}
export async function myDocuments() {
  const out = {}
  ;(await withUrls(must(await sb.from('documents').select('*').eq('customer_id', await uid())))).forEach((x) => { out[x.kind] = x })
  return out
}
export async function uploadDocument(file, kind) { await upload(file, kind); return true }
/** Take back a wrong photo, file and row (schema-11.sql). Not one the office already approved: that one is replaced instead. */
export async function removeDocument(kind) {
  const me = await uid()
  const row = must(await sb.from('documents').select('path, status').eq('customer_id', me).eq('kind', kind).maybeSingle())
  if (!row) return true
  if (row.status === 'verified') throw new Error('The office already checked this photo. Take a new one to replace it.')
  must(await sb.storage.from('documents').remove([row.path]))
  const gone = must(await sb.from('documents').delete().eq('customer_id', me).eq('kind', kind).select('kind'))
  if (!gone.length) throw new Error('This needs a database update: run the newest supabase/schema-*.sql file in the Supabase SQL Editor.')
  return true
}
export async function customerDocs(customerId) { return withUrls(must(await sb.from('documents').select('*').eq('customer_id', customerId))) }
/** Photos staff took at the desk for one rental (walk-ins) */
export async function bookingDocs(bookingId) { return withUrls(must(await sb.from('documents').select('*').eq('booking_id', bookingId))) }
/** Approve all of a customer's photos, or reject some (kinds) or all with a reason the customer sees */
export async function reviewDocs(customerId, approve, reason = null, kinds = null) {
  must(await sb.rpc('review_documents', { p_customer: customerId, p_approve: approve, p_reason: reason, p_kinds: kinds }))
  // rejected: a short message in the customer's Notifications and on their phone (schema-11.sql allows the kind)
  if (!approve) {
    try { pushNotice(await sendNotice({ customerId, kind: 'docs_rejected', data: { reason: reason?.trim() || '', kinds } })) } catch { /* the rejection is saved; only the message failed */ }
  }
  return true
}
export const verifyDocs = (customerId) => reviewDocs(customerId, true)
/** Everyone's photos with links, for the Verifications list */
export async function verificationList() {
  const [docs, ppl] = await Promise.all([sb.from('documents').select('*').not('customer_id', 'is', null).order('uploaded_at', { ascending: false }), people()])
  return { docs: await withUrls(must(docs)), people: ppl }
}
/** Staff photographed the real cards: photos = { kind: Blob }. On the customer's account, or on the rental for walk-ins. */
export async function deskSaveDocs({ customerId = null, bookingId = null, photos }) {
  for (const [kind, blob] of Object.entries(photos)) {
    const path = customerId ? `${customerId}/${kind}-desk-${Date.now()}.jpg` : `walkin/${bookingId}/${kind}-${Date.now()}.jpg`
    must(await sb.storage.from('documents').upload(path, blob, { contentType: 'image/jpeg' }))
    must(await sb.rpc('desk_save_document', { p_kind: kind, p_path: path, p_customer: customerId, p_booking: customerId ? null : bookingId }))
  }
  return true
}

// ── Contracts (schema-10.sql + schema-13.sql): the company's contract (templates, PDF or Word) and the numbered contracts ──
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const tplOut = (x) => x && ({
  id: x.id, version: x.version, title: x.title, path: x.path, pages: x.pages, active: x.active, createdAt: x.created_at,
  note: x.note || '', sourcePath: x.source_path || null, word: !!x.source_path, fields: x.fields || [], activatedAt: x.activated_at || null,
})
const contractOut = (x) => x && ({
  id: x.id, no: x.contract_no || '', status: x.status || 'signed', bookingId: x.booking_id, version: x.version, kind: x.kind,
  templateId: x.template_id ?? null, templateVersion: x.template_version ?? null, path: x.pdf_path || null, signedAt: x.signed_at || null,
  staffName: x.staff_name || '', customerId: x.customer_id || null, customerNo: x.customer_no || '', customerName: x.customer_name || '',
  customerPhone: x.customer_phone || '', carId: x.car_id ?? null, carName: x.car_name || '', plate: x.plate || '',
  pickupAt: x.pickup_at || null, returnAt: x.return_at || null, closedAt: x.closed_at || null, voidedAt: x.voided_at || null,
  voidReason: x.void_reason || '', fileName: x.file_name || '', signaturePath: x.signature_path || null, fields: x.fields || {},
  createdAt: x.created_at || x.signed_at, bookingStatus: one(x.bookings)?.status || null,
})
const eventOut = (x) => ({ id: x.id, type: x.type, by: x.staff_name || '', note: x.note || '', at: x.created_at })

export async function contractTemplates() {
  const [rows, usage] = await Promise.all([
    sb.from('contract_templates').select('*').order('version', { ascending: false }),
    sb.rpc('contract_template_usage'), // before schema-13.sql: no counts, the list still shows
  ])
  const list = must(rows)
  const used = Object.fromEntries((usage.data || []).map((u) => [u.template_version, +u.signed]))
  const ids = [...new Set(list.map((x) => x.uploaded_by).filter(Boolean))]
  const names = {}
  if (ids.length) { const { data } = await sb.from('profiles').select('id, full_name, email').in('id', ids); (data || []).forEach((p) => { names[p.id] = p.full_name || p.email || '' }) }
  return list.map((x) => ({ ...tplOut(x), uploadedBy: names[x.uploaded_by] || '', signed: used[x.version] || 0 }))
}
export async function activeContract() { return tplOut(must(await sb.from('contract_templates').select('*').eq('active', true).maybeSingle())) }
/** bytes: the PDF everyone sees (for a Word template: its pages with the blanks showing). word: the .docx itself, fields: its blanks */
export async function addContractTemplate({ title, note = '', bytes, pages, makeActive, word = null, fields = [] }) {
  const base = `templates/${Date.now()}`
  must(await sb.storage.from('contracts').upload(`${base}.pdf`, new Blob([bytes], { type: 'application/pdf' }), { contentType: 'application/pdf' }))
  if (word) must(await sb.storage.from('contracts').upload(`${base}.docx`, new Blob([word], { type: DOCX }), { contentType: DOCX }))
  const row = must(await sb.from('contract_templates').insert({
    title, path: `${base}.pdf`, pages, version: 0, ...(note.trim() ? { note: note.trim() } : {}), ...(word ? { source_path: `${base}.docx`, fields } : {}),
  }).select().single())
  if (makeActive) await setActiveContract(row.id)
  return tplOut(row)
}
export async function setActiveContract(id) { must(await sb.rpc('set_active_contract', { p_id: id })); return true }

/** A rental's contracts, newest first (only the ones with a signed file) */
export async function bookingContracts(bookingId) {
  return must(await sb.from('contracts').select('*').eq('booking_id', bookingId).not('pdf_path', 'is', null).order('version', { ascending: false })).map(contractOut)
}
/** The contract to sign for a rental: the one waiting for a signature, or a new one when signing again. It has its number. */
export async function prepareContract(bookingId) { return contractOut(must(await sb.rpc('contract_prepare', { p_booking: +bookingId }))) }
/**
 * Save the signed PDF (kind 'signed') or a scanned paper contract (kind 'scan') and lock the contract.
 * signature: the customer's signature as a PNG Blob. fields: every {blank} as it was written.
 */
export async function saveContract(contract, bytes, { kind = 'signed', templateId = null, fields = {}, signature = null } = {}) {
  const base = `signed/${contract.bookingId}/${contract.no}-${Date.now()}`
  must(await sb.storage.from('contracts').upload(`${base}.pdf`, new Blob([bytes], { type: 'application/pdf' }), { contentType: 'application/pdf' }))
  if (signature) must(await sb.storage.from('contracts').upload(`${base}-signature.png`, signature, { contentType: 'image/png' }))
  return contractOut(must(await sb.rpc('contract_sign', {
    p_id: contract.id, p_path: `${base}.pdf`, p_kind: kind, p_template: templateId, p_fields: fields, p_signature: signature ? `${base}-signature.png` : null,
  })))
}

// The Contracts page: search, filters, pages of 25, newest first
const likeSafe = (q) => q.replace(/[\\%_]/g, (c) => '\\' + c)
function contractFilter(q, { search = '', status = 'all', from = null, to = null, carId = null } = {}) {
  if (search.trim()) q = q.like('search', `%${likeSafe(search.trim().toLowerCase())}%`)
  if (status && status !== 'all') q = q.eq('status', status)
  if (from) q = q.gte('created_at', from)
  if (to) q = q.lt('created_at', to)
  if (carId) q = q.eq('car_id', carId)
  return q
}
export async function contractsList({ page = 0, size = 25, ...filters } = {}) {
  const { data, count, error } = await contractFilter(sb.from('contracts').select('*, bookings(status)', { count: 'exact' }), filters)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * size, page * size + size - 1)
  if (error) throw friendly(error)
  return { rows: data.map(contractOut), total: count || 0 }
}
/** Every contract that matches (for Export list), 1000 at a time */
export async function contractsAll(filters = {}) {
  const out = []
  for (let i = 0; i < 20; i++) {
    const rows = must(await contractFilter(sb.from('contracts').select('*'), filters).order('created_at', { ascending: false }).order('id', { ascending: false }).range(i * 1000, i * 1000 + 999))
    out.push(...rows.map(contractOut))
    if (rows.length < 1000) break
  }
  return out
}
export async function contractCounts({ search = '', from = null, to = null, carId = null } = {}) {
  return must(await sb.rpc('contract_counts', { p_q: search.trim() || null, p_from: from, p_to: to, p_car: carId || null }))
}
export async function contractStats() { return must(await sb.rpc('contract_stats')) }
export async function contractEvents(id) {
  return must(await sb.from('contract_events').select('*').eq('contract_id', id).order('created_at').order('id')).map(eventOut)
}
/** The manager or the owner, with a reason. The contract stays in the list, marked voided. */
export async function voidContract(id, reason) { return contractOut(must(await sb.rpc('contract_void', { p_id: id, p_reason: reason }))) }
/** The PDF's file name (cleaned by the database too) */
export async function renameContract(id, name) { return contractOut(must(await sb.rpc('contract_rename', { p_id: id, p_name: name }))) }

/** A private file for a while: to view, to download (name), or to send on WhatsApp */
export async function contractLink(path, { seconds = 600, download } = {}) {
  return must(await sb.storage.from('contracts').createSignedUrl(path, seconds, download ? { download } : undefined)).signedUrl
}
export async function contractFile(path) { return must(await sb.storage.from('contracts').download(path)) }
/** Fuel and km when the car left (the desk's New rental) */
export async function setHandoverInfo(id, { fuelOut, kmOut }) {
  must(await sb.from('bookings').update({ fuel_out: fuelOut || null, km_out: kmOut ?? null }).eq('id', id))
  return true
}

// ── Staff ──
export async function allBookings() {
  return must(await sb.from('bookings').select(BOOKING).order('starts_at', { ascending: false }).limit(1000)).map(bookingOut)
}
export async function setStatus(id, status, extra = {}) {
  must(await sb.from('bookings').update({ status, ...extra }).eq('id', id))
  return getBooking(id)
}
// Walk-in rental from the staff desk: the car is rented from now until endsAt (schema-4.sql)
export async function rentOut({ carId, customerId, name, phone, lang, endsAt, total, note }) {
  const args = { p_car: +carId, p_name: name, p_phone: phone, p_lang: lang, p_ends: endsAt, p_total: total ?? null, p_note: note || null }
  if (customerId) args.p_customer = customerId // signed-up customer (schema-5.sql)
  const id = must(await sb.rpc('staff_rent_out', args))
  return getBooking(id)
}
export async function markReminded(id) { must(await sb.from('bookings').update({ reminded_at: new Date().toISOString() }).eq('id', id)); return true }
export const quickReturn = (id) => setStatus(id, 'completed')

// ── In-app messages from the office (schema-5.sql) ──
export async function sendNotice({ customerId, bookingId = null, kind = 'message', data = {}, title = null, body = null }) {
  return must(await sb.from('notices').insert({ customer_id: customerId, booking_id: bookingId, kind, data, title, body }).select('id').single()).id
}
export async function myNotices() {
  const { data, error } = await sb.from('notices').select('*').eq('customer_id', await uid()).order('created_at', { ascending: false }).limit(50)
  return error ? [] : data // before schema-5.sql there is no notices table: just no messages
}
export async function markNoticesRead() { await sb.from('notices').update({ read_at: new Date().toISOString() }).eq('customer_id', await uid()).is('read_at', null); return true }
export const handOver = (id, { fuelOut, kmOut, damageNotes }) => setStatus(id, 'active', { fuel_out: fuelOut, km_out: kmOut, damage_notes: damageNotes || '' })
export const closeReturn = (id, { fuelIn, kmIn, extraCharges, damageNotes }) =>
  setStatus(id, 'completed', { fuel_in: fuelIn, km_in: kmIn, extra_charges: extraCharges, damage_notes: damageNotes || '' })

// ── Admin ──
export async function adminCars() {
  const [cars, [b, r]] = await Promise.all([sb.from('cars').select('*').order('name'), carExtras()])
  return must(cars).map((c) => carOut(c, b, r))
}
let hasSpin
async function spinColumns() {
  if (hasSpin === undefined) hasSpin = !(await sb.from('cars').select('spin, specs').limit(1)).error
  return hasSpin
}
async function uploadAll(files, folder = '') {
  const out = []
  for (const f of files) {
    const path = `${folder}${Date.now()}-${out.length}-${f.name.replace(/[^\w.-]+/g, '-')}`
    must(await sb.storage.from('car-photos').upload(path, f, { contentType: f.type }))
    out.push(path)
  }
  return out
}
/** pics: all photos in order, { path } already saved or { file } new (made smaller first, so the menu loads fast) */
export async function saveCar(car, pics = [], spinFiles = null) {
  const paths = []
  for (const p of pics) {
    if (p.path) { paths.push(p.path); continue }
    const small = await imageCompression(p.file, { maxSizeMB: 0.6, maxWidthOrHeight: 1600, useWebWorker: true }).catch(() => p.file)
    paths.push((await uploadAll([new File([small], p.file.name, { type: small.type || p.file.type })]))[0])
  }
  const row = {
    name: car.name, plate: car.plate || null, type: car.type, gearbox: car.gearbox, seats: +car.seats, fuel: car.fuel,
    price_per_day: +car.pricePerDay, occasions: car.occasions || [], photos: paths,
  }
  if (await spinColumns()) {
    row.specs = car.specs || {}
    if (spinFiles) row.spin = await uploadAll(spinFiles, 'spin/')
  } else if (spinFiles?.length) {
    throw new Error('Run supabase/schema-3.sql once to turn on 360° photos.')
  }
  if (car.id) must(await sb.from('cars').update(row).eq('id', car.id))
  else must(await sb.from('cars').insert(row))
  return true
}
/** Change only { status, specs }: to the garage, off the menu, back in the menu. Not while the car is rented out. */
export async function patchCar(id, { status, specs }) {
  const rows = must(await sb.from('cars').update({ status, ...(specs ? { specs } : {}) }).eq('id', id).neq('status', 'rented').select('id'))
  if (!rows.length) throw new Error('This car is rented out right now. Mark it as returned first.')
  return true
}
export async function people() { return must(await sb.from('profiles').select('*').order('created_at', { ascending: false })).map(profileOut) }
export async function setBlocked(id, blocked) { must(await sb.rpc('set_blocked', { p_user: id, p_blocked: blocked })); return true }
export async function setRole(id, role) { must(await sb.rpc('set_role', { p_user: id, p_role: role })); return true }
export async function findPerson(email) {
  return profileOut(must(await sb.from('profiles').select('*').ilike('email', email.trim()).maybeSingle()))
}
export async function allDocuments() {
  return must(await sb.from('documents').select('*').not('customer_id', 'is', null)).map((x) => docOut(x))
}
export async function extensions() {
  return must(await sb.from('extensions').select(`*, bookings(${BOOKING.replace(', extensions(*)', '')})`).order('created_at', { ascending: false }))
    .map((e) => ({ id: e.id, days: e.days, newEndsAt: e.new_ends_at, price: +e.price, status: e.status, createdAt: e.created_at, booking: bookingOut(e.bookings) }))
}
export async function decideExtension(id, approve) { must(await sb.rpc('decide_extension', { p_id: id, p_approve: approve })); return true }
export async function allExtras() { return must(await sb.from('extras').select('*').order('sort')).map((e) => ({ ...e, price: +e.price })) }
export async function saveExtra(id, patch) { must(await sb.from('extras').update(patch).eq('id', id)); return true }
export async function allPromos() { return must(await sb.from('promo_codes').select('*').order('created_at')).map(promoOut) }
export async function savePromo(p) {
  must(await sb.from('promo_codes').upsert({
    code: p.code.trim().toUpperCase(), title: p.title, description: p.description || '', kind: p.kind, value: +p.value,
    occasion: p.occasion || null, min_days: p.minDays || null, first_only: !!p.firstOnly, valid_until: p.validUntil || null, active: p.active !== false,
  }))
  return true
}
export async function setSetting(key, value) { must(await sb.from('app_settings').upsert({ key, value })); return true }
export async function allReviews() {
  return must(await sb.from('reviews').select('*, cars(name)').order('created_at', { ascending: false }))
    .map((r) => ({ id: r.id, rating: r.rating, tags: r.tags, comment: r.comment, hidden: r.hidden, reply: r.reply, createdAt: r.created_at, name: r.author || '', car: one(r.cars)?.name || '' }))
}
export async function updateReview(id, patch) { must(await sb.from('reviews').update(patch).eq('id', id)); return true }
export async function sentReminders() { return must(await sb.from('reminders').select('*')) }
export async function logReminder(bookingId, kind) {
  const { error } = await sb.from('reminders').insert({ booking_id: bookingId, kind })
  if (error && error.code !== '23505') throw friendly(error) // already logged is fine
  return true
}

// ── Staff page: email + password sign-in, and the owner password (schema-6.sql) ──
export async function signInWithPassword(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new Error(/invalid login|invalid credentials/i.test(error.message) ? 'Wrong email or password.' : friendly(error).message)
  return true
}
export async function setMyPassword(password) {
  if ((password || '').length < 8) throw new Error('Use at least 8 characters.') // the same rule as Supabase → Authentication
  const { error } = await sb.auth.updateUser({ password }); if (error) throw friendly(error); return true }
export async function ownerStatus() {
  const { data, error } = await sb.rpc('owner_status')
  return error ? { hasPassword: false, until: null, missing: true } : { hasPassword: !!data?.hasPassword, until: data?.until || null }
}
export async function ownerUnlock(password) {
  const r = must(await sb.rpc('owner_unlock', { p_password: password }))
  if (!r?.ok) throw new Error(r?.error || 'Wrong owner password.')
  return r.until
}
export async function ownerLock() { must(await sb.rpc('owner_lock')); return true }
export async function setOwnerPassword(next, old) { must(await sb.rpc('set_owner_password', { p_new: next, p_old: old || null })); return true }

// ── Phone notifications (schema-7.sql + the "push" edge function) ──
export async function savePush(sub) {
  must(await sb.rpc('save_push_subscription', { p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth, p_ua: navigator.userAgent.slice(0, 200) }))
  return true
}
export async function deletePush(endpoint) { must(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint)); return true }
export async function pushTest() {
  const { data, error } = await sb.functions.invoke('push', { body: { type: 'test' } })
  if (error) throw new Error('Phone notifications are not set up on the server yet.')
  return data
}
/** Staff sent an in-app message: put it on the customer's phone too (best effort) */
export async function pushNotice(id) { if (id) await sb.functions.invoke('push', { body: { type: 'notice', id } }).catch(() => {}) }
