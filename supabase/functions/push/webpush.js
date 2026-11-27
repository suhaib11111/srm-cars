// Web Push (RFC 8030 / 8291 / 8292) using only WebCrypto, so it runs the same in Supabase Edge (Deno) and Node 20+.
// sendWebPush({ endpoint, p256dh, auth }, 'text', { subject, publicKey, privateKey }) → { status, ok, text }

const enc = new TextEncoder()

export const b64u = {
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
export async function vapidHeader(endpoint, subject, publicKey, privateKey) {
  const pub = b64u.decode(publicKey) // 0x04 || x || y
  const jwk = { kty: 'EC', crv: 'P-256', x: b64u.encode(pub.slice(1, 33)), y: b64u.encode(pub.slice(33, 65)), d: privateKey, ext: true }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const head = b64u.encode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const body = b64u.encode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })))
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${body}`)))
  return `vapid t=${head}.${body}.${b64u.encode(sig)}, k=${publicKey}`
}

/** aes128gcm: only the phone that subscribed can read the message */
export async function encryptPayload(p256dh, auth, text) {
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

export async function sendWebPush(sub, text, { subject, publicKey, privateKey, ttl = 12 * 3600, urgency = 'high', topic } = {}) {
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
