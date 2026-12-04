// SRM CARS – "push": notifications on the customer's phone (Web Push), even when the app is closed.
//   { type: 'tick' }        the timer (pg_cron, schema-7.sql) every 30 min: return reminders every 3 hours in the
//                           last week before the return – never at night (23:00–08:00 Erbil time)
//   { type: 'notice', id }  staff tapped "Send in the app now", or rejected ID / licence photos: that message goes to the customer's phones too
//   { type: 'test' }        a signed-in customer checks that notifications reach their phone
// Secret: VAPID_PRIVATE_KEY (Supabase → Edge Functions → Secrets). The public key below is public on purpose.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendWebPush } from './webpush.js'

const PUBLIC_KEY = 'BPcuen5XE45GGrGo6RMNB7hT7MMmf17djcrnNgdvjoGxBa2kWmM7K5d813sTTI5GTNZ09NHRzgQ2CUgRF0djjB4'
const SUBJECT = 'https://suhaib11111.github.io/srm-cars/'
const STAFF = ['driver', 'staff', 'manager', 'owner']
const HOUR = 3600e3, DAY = 24 * HOUR

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

// [title, text] in every app language. {name} = first name, {car} = model, {time} = when it is due back
// Kurdish, Arabic and Persian have no English inside: "your car" instead of the model (only SRM CARS stays)
type Msg = [string, string]
type Words = { hi: string; soon: Msg; last: Msg; late: Msg; message: string; test: Msg; rejected: Msg }
const TEXT: Record<string, Words> = {
  en: {
    hi: 'Hi {name}! ', message: 'Message from SRM CARS',
    soon: ['Your {car} is due back soon 🚗', 'Please bring it back by {time}. Need more days? Tap to extend.'],
    last: ['Less than 24 hours left ⏰', 'Please bring the {car} back by {time}. Need it longer? Tap to extend.'],
    late: ['The {car} is past its return time ⚠️', 'It was due back {time}. Please bring it to the office or call us.'],
    rejected: ['Photos not accepted 📸', 'Reason: {reason}. Tap to take new ones.'],
    test: ['Notifications are on ✅', 'We’ll remind you here before your car is due back. Drive safely!'],
  },
  ku: {
    hi: 'سڵاو {name}! ', message: 'نامە لە SRM CARS',
    soon: ['کاتی گەڕاندنەوەی ئۆتۆمبێلەکەت نزیکە 🚗', 'تکایە تا {time} بیگەڕێنەوە. ڕۆژی زیاترت پێویستە؟ بۆ درێژکردنەوە دایبگرە.'],
    last: ['کەمتر لە 24 کاتژمێر ماوە ⏰', 'تکایە ئۆتۆمبێلەکە تا {time} بگەڕێنەوە. ماوەی زیاترت پێویستە؟ بۆ درێژکردنەوە دایبگرە.'],
    late: ['کاتی گەڕاندنەوەی ئۆتۆمبێلەکەت تێپەڕیوە ⚠️', 'کاتی گەڕاندنەوە: {time}. تکایە بیهێنەرەوە بۆ نووسینگە یان پەیوەندیمان پێوە بکە.'],
    rejected: ['وێنەکان قبوڵ نەکران 📸', 'هۆکار: {reason}. بۆ گرتنی وێنەی نوێ دایبگرە.'],
    test: ['ئاگادارکردنەوەکان چالاکن ✅', 'پێش کاتی گەڕاندنەوەی ئۆتۆمبێلەکەت، لێرە بیرت دەخەینەوە. ڕێگەیەکی سەلامەت!'],
  },
  ar: {
    hi: 'مرحبًا {name}! ', message: 'رسالة من SRM CARS',
    soon: ['اقترب موعد إرجاع سيارتك 🚗', 'يرجى إرجاعها قبل {time}. تحتاج أيامًا إضافية؟ اضغط للتمديد.'],
    last: ['بقي أقل من 24 ساعة ⏰', 'يرجى إرجاع السيارة قبل {time}. تحتاجها لمدة أطول؟ اضغط للتمديد.'],
    late: ['فات موعد إرجاع سيارتك ⚠️', 'موعد الإرجاع: {time}. يرجى إعادتها إلى المكتب أو الاتصال بنا.'],
    rejected: ['لم تُقبل الصور 📸', 'السبب: {reason}. اضغط لالتقاط صور جديدة.'],
    test: ['الإشعارات مفعّلة ✅', 'سنذكّرك هنا قبل موعد إرجاع سيارتك. قيادة آمنة!'],
  },
  tr: {
    hi: 'Merhaba {name}! ', message: "SRM CARS'tan mesaj",
    soon: ['{car} için iade zamanı yaklaşıyor 🚗', 'Lütfen aracı şu zamana kadar getir: {time}. Daha fazla gün mü lazım? Uzatmak için dokun.'],
    last: ['24 saatten az kaldı ⏰', 'Lütfen {car} aracını şu zamana kadar getir: {time}. Daha uzun mu lazım? Uzatmak için dokun.'],
    late: ['{car} için iade zamanı geçti ⚠️', 'İade zamanı: {time}. Lütfen aracı ofise getir ya da bizi ara.'],
    rejected: ['Fotoğraflar kabul edilmedi 📸', 'Neden: {reason}. Yenilerini çekmek için dokun.'],
    test: ['Bildirimler açık ✅', 'İade zamanı gelmeden sana buradan hatırlatacağız. İyi yolculuklar!'],
  },
  fa: {
    hi: 'سلام {name}! ', message: 'پیام از SRM CARS',
    soon: ['زمان بازگرداندن ماشین نزدیک است 🚗', 'لطفاً تا {time} آن را برگردانید. روزهای بیشتری لازم دارید؟ برای تمدید ضربه بزنید.'],
    last: ['کمتر از 24 ساعت مانده ⏰', 'لطفاً ماشین را تا {time} برگردانید. زمان بیشتری لازم دارید؟ برای تمدید ضربه بزنید.'],
    late: ['زمان بازگرداندن ماشین گذشته است ⚠️', 'زمان بازگرداندن: {time}. لطفاً آن را به دفتر بیاورید یا با ما تماس بگیرید.'],
    rejected: ['عکس‌ها پذیرفته نشدند 📸', 'دلیل: {reason}. برای گرفتن عکس‌های جدید ضربه بزنید.'],
    test: ['اعلان‌ها روشن است ✅', 'پیش از زمان بازگرداندن ماشین، همین‌جا به شما یادآوری می‌کنیم. سفر بی‌خطر!'],
  },
  de: {
    hi: 'Hallo {name}! ', message: 'Nachricht von SRM CARS',
    soon: ['Rückgabe bald: {car} 🚗', 'Bitte bring das Auto bis {time} zurück. Brauchst du mehr Tage? Tippe zum Verlängern.'],
    last: ['Weniger als 24 Stunden ⏰', 'Rückgabe {car}: bis {time}. Brauchst du das Auto länger? Tippe zum Verlängern.'],
    late: ['Rückgabe überfällig: {car} ⚠️', 'Die Rückgabe war fällig: {time}. Bitte bring das Auto ins Büro oder ruf uns an.'],
    rejected: ['Fotos nicht angenommen 📸', 'Grund: {reason}. Tippe, um neue aufzunehmen.'],
    test: ['Mitteilungen sind an ✅', 'Wir erinnern dich hier, bevor dein Auto zurück muss. Gute Fahrt!'],
  },
  fr: {
    hi: 'Bonjour {name} ! ', message: 'Message de SRM CARS',
    soon: ['Retour bientôt : {car} 🚗', 'Merci de rendre la voiture avant : {time}. Besoin de plus de jours ? Touchez pour prolonger.'],
    last: ['Moins de 24 heures ⏰', 'Retour {car} avant : {time}. Besoin de plus de temps ? Touchez pour prolonger.'],
    late: ['Retour dépassé : {car} ⚠️', 'Le retour était prévu : {time}. Merci de rapporter la voiture au bureau ou de nous appeler.'],
    rejected: ['Photos refusées 📸', 'Motif : {reason}. Touchez pour en prendre de nouvelles.'],
    test: ['Les notifications sont activées ✅', 'Nous vous préviendrons ici avant le retour de votre voiture. Bonne route !'],
  },
}
const LOCALE: Record<string, string> = { en: 'en-GB', ku: 'ckb-IQ', ar: 'ar-IQ', tr: 'tr-TR', fa: 'fa-IR', de: 'de-DE', fr: 'fr-FR' }
const words = (lang?: string) => TEXT[lang || 'en'] || TEXT.en
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '')
const textDir = (lang?: string) => (['ku', 'ar', 'fa'].includes(lang || '') ? 'rtl' : 'ltr')
/** "Hi Ahmed! " – in right-to-left languages a name in English letters is left out: "سڵاو! " */
function hello(lang: string, name?: string | null) {
  const first = name?.trim().split(/\s+/)[0] || ''
  const ok = first && (textDir(lang) === 'ltr' || /\p{Script=Arabic}/u.test(first))
  return fill(words(lang).hi, { name: ok ? first : '' }).replace(/\s+!/, ok ? '$&' : '!')
}
/** Right-to-left marks around the text, so it starts from the right even on a phone set to English */
const side = (lang: string, s: string) => (textDir(lang) === 'rtl' ? `\u200F${s}\u200F` : s)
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
/** Due soon · last 24 hours · late. Tapping it opens the booking (extend, call, directions) */
function reminder(lang: string, name: string | null | undefined, car: string, endsAt: string, bookingId: number) {
  const w = words(lang), left = new Date(endsAt).getTime() - Date.now()
  const [title, body] = left < 0 ? w.late : left < DAY ? w.last : w.soon
  const v = { car, time: when(endsAt, lang) }
  return { title: side(lang, fill(title, v)), body: side(lang, hello(lang, name) + fill(body, v)), url: `bookings/${bookingId}`, tag: `return-${bookingId}`, lang: lang === 'ku' ? 'ckb' : lang, dir: textDir(lang) }
}

/** iPhones always put the title on the left and add "from SRM CARS" under it (Apple's code ignores dir). So for Kurdish,
 *  Arabic and Persian the title there is only the emoji, and the headline is the first line of the text, which is right-to-left. */
function forPhone(endpoint: string, p: Record<string, unknown>) {
  if (p.dir !== 'rtl' || !new URL(endpoint).hostname.endsWith('push.apple.com')) return p
  const [, head, emoji] = String(p.title).replace(/\u200F/g, '').match(/^(.*?)\s*(\p{Extended_Pictographic}\uFE0F?)?$/su)!
  return { ...p, title: emoji || '💬', body: `\u200F${head}\u200F\n${p.body}` }
}

/** Send to every phone the person turned notifications on for; forget phones that unsubscribed */
async function pushTo(userId: string, payload: Record<string, unknown>) {
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  if (!privateKey) { console.error('VAPID_PRIVATE_KEY secret is missing'); return 0 }
  const { data: subs } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId)
  let sent = 0
  for (const s of subs ?? []) {
    try {
      const r = await sendWebPush(s, JSON.stringify(forPhone(s.endpoint, payload)), { subject: SUBJECT, publicKey: PUBLIC_KEY, privateKey, topic: String(payload.tag || '').replace(/[^\w-]/g, '').slice(0, 32) || undefined })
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
  const { data: p } = await db.from('profiles').select('id, role, language, full_name').eq('id', data.user.id).maybeSingle()
  return p as { id: string; role: string; language: string; full_name: string | null } | null
}

/** Every 30 minutes: app customers with a car due back within 7 days get a reminder every 3 hours (not at night) */
async function tick() {
  const now = Date.now()
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Baghdad' }).format(now))
  if (hour >= 23 || hour < 8) return { quiet: true }
  const { data, error } = await db.from('bookings')
    .select('id, customer_id, ends_at, reminded_at, cars(name), profiles(language, full_name)')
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
    pushed += await pushTo(b.customer_id, reminder(lang, b.profiles?.full_name, car, b.ends_at, b.id))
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
      const lang = me.language || 'en', w = words(lang)
      return json({ sent: await pushTo(me.id, { title: side(lang, w.test[0]), body: side(lang, hello(lang, me.full_name) + w.test[1]), url: 'notifications', tag: 'test', lang: lang === 'ku' ? 'ckb' : lang, dir: textDir(lang) }) })
    }

    if (type === 'notice') {
      if (!STAFF.includes(me.role)) return json({ error: 'Staff only.' }, 403)
      const { data: n } = await db.from('notices').select('*').eq('id', id).maybeSingle()
      if (!n) return json({ error: 'Message not found.' }, 404)
      const { data: p } = await db.from('profiles').select('language, full_name').eq('id', n.customer_id).maybeSingle()
      const lang = p?.language || 'en', w = words(lang)
      const payload = n.kind === 'return_reminder'
        ? reminder(lang, p?.full_name, n.data?.car || '', n.data?.endsAt, n.booking_id)
        : n.kind === 'docs_rejected' // short: what was wrong, and a tap opens the photos
          ? { title: side(lang, w.rejected[0]), body: side(lang, fill(w.rejected[1], { reason: n.data?.reason || '' })), url: 'documents', tag: 'docs-rejected', lang: lang === 'ku' ? 'ckb' : lang, dir: textDir(lang) }
          : { title: n.title || side(lang, w.message), body: n.body || '', url: 'notifications', tag: `msg-${n.id}`, dir: textDir(lang) }
      return json({ sent: await pushTo(n.customer_id, payload) })
    }
    return json({ error: 'Unknown request.' }, 400)
  } catch (e) {
    console.error(e)
    return json({ error: 'Something went wrong.' }, 500)
  }
})
