// @ts-nocheck
// SINGLE-FILE COPY of index.ts + webpush.js for pasting into Supabase → Edge Functions → "Via editor" (name: push, Verify JWT: off).
// Keep it in step with index.ts and webpush.js.

// Web Push (RFC 8030 / 8291 / 8292) using only WebCrypto, so it runs the same in Supabase Edge (Deno) and Node 20+.
// sendWebPush({ endpoint, p256dh, auth }, 'text', { subject, publicKey, privateKey }) → { status, ok, text }

const enc = new TextEncoder()

const b64u = {
  encode(bytes) {
    let s = ''
    for (const b of bytes) s += String.fromCharCode(b)
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  },
  decode(str) {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4))
    return Uint8Array.from(s, (c) => c.charCodeAt(0))
  },
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of parts) { out.set(p, i); i += p.length }
  return out
}

async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data))
}

/** VAPID: a short signed token that tells the push service the message comes from SRM CARS */
async function vapidHeader(endpoint, subject, publicKey, privateKey) {
  const pub = b64u.decode(publicKey) // 0x04 || x || y
  const jwk = { kty: 'EC', crv: 'P-256', x: b64u.encode(pub.slice(1, 33)), y: b64u.encode(pub.slice(33, 65)), d: privateKey, ext: true }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = b64u.encode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64u.encode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)))
  return `vapid t=${head}.${body}.${b64u.encode(sig)}, k=${publicKey}`
}

/** aes128gcm: only the phone that subscribed can read the message */
async function encryptPayload(p256dh, auth, text) {
  const uaPublic = b64u.decode(p256dh)
  const authSecret = b64u.decode(auth)
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256))

  const prkKey = await hmac(authSecret, shared)
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const prk = await hmac(salt, ikm)
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16)
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12)

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))))

  const head = new Uint8Array(16 + 4 + 1 + asPublic.length)
  head.set(salt, 0)
  new DataView(head.buffer).setUint32(16, 4096)
  head[20] = asPublic.length
  head.set(asPublic, 21)
  return concat(head, cipher)
}

async function sendWebPush(sub, text, { subject, publicKey, privateKey, ttl = 12 * 3600, urgency = 'high', topic } = {}) {
  const headers = {
    Authorization: await vapidHeader(sub.endpoint, subject, publicKey, privateKey),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(ttl),
    Urgency: urgency,
  }
  if (topic) headers.Topic = topic // an undelivered older message with the same topic is replaced
  const res = await fetch(sub.endpoint, { method: 'POST', headers, body: await encryptPayload(sub.p256dh, sub.auth, text) })
  return { status: res.status, ok: res.ok, text: res.ok ? '' : await res.text().catch(() => '') }
}

// SRM CARS – "push": notifications on the customer's phone (Web Push), even when the app is closed.
//   { type: 'tick' }        the timer (pg_cron, schema-7.sql) every 30 min: return reminders every 3 hours in the
//                           last week before the return – never at night (23:00–08:00 Erbil time)
//   { type: 'notice', id }  staff tapped "Send in the app now": that message goes to the customer's phones too
//   { type: 'test' }        a signed-in customer checks that notifications reach their phone
// Secret: VAPID_PRIVATE_KEY (Supabase → Edge Functions → Secrets). The public key below is public on purpose.
import { createClient } from 'npm:@supabase/supabase-js@2'

const PUBLIC_KEY = 'BPcuen5XE45GGrGo6RMNB7hT7MMmf17djcrnNgdvjoGxBa2kWmM7K5d813sTTI5GTNZ09NHRzgQ2CUgRF0djjB4'
const SUBJECT = 'https://suhaib11111.github.io/srm-cars/'
const STAFF = ['driver', 'staff', 'manager', 'owner']
const HOUR = 3600e3, DAY = 24 * HOUR

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

type Words = { reminder: string; returnBy: string; late: string; message: string; testTitle: string; testBody: string }
const TEXT: Record<string, Words> = {
  en: { reminder: 'Return reminder', returnBy: 'Please return the {car} by {time}.', late: 'The {car} was due back at {time}. Please bring it back or call us.', message: 'Message from SRM CARS', testTitle: 'Notifications are on', testBody: 'You will get your SRM CARS reminders here.' },
  ku: { reminder: 'بیرخستنەوەی گەڕاندنەوە', returnBy: 'تکایە {car} تا {time} بگەڕێنەوە.', late: 'کاتی گەڕاندنەوەی {car} {time} بوو. تکایە بیگەڕێنەوە یان پەیوەندیمان پێوە بکە.', message: 'نامە لە SRM CARS', testTitle: 'ئاگادارکردنەوەکان چالاکن', testBody: 'بیرخستنەوەکانی SRM CARS لێرە پێت دەگات.' },
  ar: { reminder: 'تذكير بالإرجاع', returnBy: 'يرجى إرجاع {car} قبل {time}.', late: 'كان موعد إرجاع {car} في {time}. يرجى إعادتها أو الاتصال بنا.', message: 'رسالة من SRM CARS', testTitle: 'الإشعارات مفعّلة', testBody: 'ستصلك تذكيرات SRM CARS هنا.' },
  tr: { reminder: 'İade hatırlatması', returnBy: 'Lütfen {car} aracını {time} tarihine kadar iade edin.', late: '{car} aracının iade zamanı {time} idi. Lütfen aracı getirin veya bizi arayın.', message: "SRM CARS'tan mesaj", testTitle: 'Bildirimler açık', testBody: 'SRM CARS hatırlatmaları buraya gelecek.' },
  fa: { reminder: 'یادآوری بازگرداندن', returnBy: 'لطفاً {car} را تا {time} برگردانید.', late: 'موعد بازگرداندن {car} ساعت {time} بود. لطفاً آن را برگردانید یا با ما تماس بگیرید.', message: 'پیام از SRM CARS', testTitle: 'اعلان‌ها روشن است', testBody: 'یادآوری‌های SRM CARS اینجا به دستتان می‌رسد.' },
  de: { reminder: 'Rückgabe-Erinnerung', returnBy: 'Bitte gib {car} bis {time} zurück.', late: '{car} sollte um {time} zurück sein. Bitte bring das Auto zurück oder ruf uns an.', message: 'Nachricht von SRM CARS', testTitle: 'Mitteilungen sind an', testBody: 'Deine SRM CARS-Erinnerungen kommen hier an.' },
  fr: { reminder: 'Rappel de retour', returnBy: 'Merci de rendre {car} avant {time}.', late: 'Le retour de {car} était prévu le {time}. Merci de rapporter le véhicule ou de nous appeler.', message: 'Message de SRM CARS', testTitle: 'Les notifications sont activées', testBody: 'Vos rappels SRM CARS arriveront ici.' },
}
const LOCALE: Record<string, string> = { en: 'en-GB', ku: 'ckb-IQ', ar: 'ar-IQ', tr: 'tr-TR', fa: 'fa-IR', de: 'de-DE', fr: 'fr-FR' }
const words = (lang?: string) => TEXT[lang || 'en'] || TEXT.en
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')
const model = (name = '') => name.replace(/\s*(19|20)\d{2}$/, '')
// the same Kurdish dates as the app (src/i18n/I18n.jsx)
const KU_MONTHS = ['کانوونی دووەم', 'شوبات', 'ئازار', 'نیسان', 'ئایار', 'حوزەیران', 'تەمووز', 'ئاب', 'ئەیلوول', 'تشرینی یەکەم', 'تشرینی دووەم', 'کانوونی یەکەم']
const KU_DAYS: Record<string, string> = { Sun: 'یەکشەممە', Mon: 'دووشەممە', Tue: 'سێشەممە', Wed: 'چوارشەممە', Thu: 'پێنجشەممە', Fri: 'هەینی', Sat: 'شەممە' }
function whenKu(d: string) {
  const p: Record<string, string> = {}
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Baghdad' })
    .formatToParts(new Date(d)).forEach((x) => { p[x.type] = x.value })
  return `${KU_DAYS[p.weekday]} ${Number(p.day)}ی ${KU_MONTHS[Number(p.month) - 1]}، ${p.hour}:${p.minute}`
}
function when(d: string, lang?: string) {
  if (lang === 'ku') return whenKu(d)
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Baghdad' }
  for (const loc of [LOCALE[lang || 'en'], 'ar-IQ', 'en-GB']) {
    try { return new Intl.DateTimeFormat(`${loc}-u-ca-gregory-nu-latn`, opts).format(new Date(d)) } catch { /* next */ }
  }
  return new Date(d).toISOString()
}
const textDir = (lang?: string) => (['ku', 'ar', 'fa'].includes(lang || '') ? 'rtl' : 'ltr')

function reminder(lang: string, car: string, endsAt: string, bookingId: number) {
  const w = words(lang)
  const late = Date.now() > new Date(endsAt).getTime()
  return { title: w.reminder, body: fill(late ? w.late : w.returnBy, { car, time: when(endsAt, lang) }), url: 'notifications', tag: `return-${bookingId}`, lang: lang === 'ku' ? 'ckb' : lang, dir: textDir(lang) }
}

/** Send to every phone the person turned notifications on for; forget phones that unsubscribed */
async function pushTo(userId: string, payload: Record<string, unknown>) {
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!privateKey) { console.error('VAPID_PRIVATE_KEY secret is missing'); return 0 }
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  let sent = 0
  for (const s of subs ?? []) {
    try {
      const r = await sendWebPush(s, JSON.stringify(payload), { subject: SUBJECT, publicKey: PUBLIC_KEY, privateKey, topic: String(payload.tag || '').replace(/[^\w-]/g, '').slice(0, 32) || undefined })
      if (r.ok) sent++
      else if (r.status === 404 || r.status === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
      else console.error('push refused', r.status, r.text.slice(0, 200))
    } catch (e) { console.error('push failed', (e as Error).message) }
  }
  return sent
}

async function caller(req: Request) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data } = await db.auth.getUser(token)
  if (!data?.user) return null
  const { data: p } = await db.from('profiles').select('id, role, language').eq('id', data.user.id).maybeSingle()
  return p as { id: string; role: string; language: string } | null
}

/** Every 30 minutes: app customers with a car due back within 7 days get a reminder every 3 hours (not at night) */
async function tick() {
  const now = Date.now()
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Baghdad' }).format(now))
  if (hour >= 23 || hour < 8) return { quiet: true }
  const { data, error } = await db.from('bookings')
    .select('id, customer_id, ends_at, reminded_at, cars(name), profiles(language)')
    .eq('status', 'active').not('customer_id', 'is', null)
    .lte('ends_at', new Date(now + 7 * DAY).toISOString())
  if (error) throw error
  let reminded = 0, pushed = 0
  for (const b of (data ?? []) as any[]) {
    if (b.reminded_at && now - new Date(b.reminded_at).getTime() < 3 * HOUR - 10 * 60e3) continue
    const car = model(b.cars?.name), lang = b.profiles?.language || 'en'
    await db.from('notices').insert({ customer_id: b.customer_id, booking_id: b.id, kind: 'return_reminder', data: { car, endsAt: b.ends_at } })
    await db.from('bookings').update({ reminded_at: new Date(now).toISOString() }).eq('id', b.id)
    reminded++
    pushed += await pushTo(b.customer_id, reminder(lang, car, b.ends_at, b.id))
  }
  return { reminded, pushed }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { type, id } = await req.json().catch(() => ({}))
    if (type === 'tick') return json(await tick())

    const me = await caller(req)
    if (!me) return json({ error: 'Sign in first.' }, 401)

    if (type === 'test') {
      const w = words(me.language)
      return json({ sent: await pushTo(me.id, { title: w.testTitle, body: w.testBody, url: 'notifications', tag: 'test', dir: textDir(me.language) }) })
    }

    if (type === 'notice') {
      if (!STAFF.includes(me.role)) return json({ error: 'Staff only.' }, 403)
      const { data: n } = await db.from('notices').select('*').eq('id', id).maybeSingle()
      if (!n) return json({ error: 'Message not found.' }, 404)
      const { data: p } = await db.from('profiles').select('language').eq('id', n.customer_id).maybeSingle()
      const lang = p?.language || 'en', w = words(lang)
      const payload = n.kind === 'return_reminder'
        ? reminder(lang, n.data?.car || '', n.data?.endsAt, n.booking_id)
        : { title: n.title || w.message, body: n.body || '', url: 'notifications', tag: `msg-${n.id}`, dir: textDir(lang) }
      return json({ sent: await pushTo(n.customer_id, payload) })
    }
    return json({ error: 'Unknown request.' }, 400)
  } catch (e) {
    console.error(e)
    return json({ error: 'Something went wrong.' }, 500)
  }
})
