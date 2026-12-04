// SRM CARS office details (the real ones, from the owner, 2 Dec 2026).
export const OFFICE = {
  name: 'SRM CARS office',
  address: 'Erbil',                 // shown next to the map; add the street when the owner gives it
  phones: ['0750 471 0017', '0770 471 0017'], // both for calls and for WhatsApp
  maps: 'https://maps.google.com/?q=36.2025510,43.9599641', // the office pin
  freeCancelHours: 24,              // free cancellation until this many hours before pick-up
}

// 0750… → 964750… (wa.me needs the international number, digits only)
export const waLink = (text = '', number = OFFICE.phones[0]) =>
  `https://wa.me/${number.replace(/\D/g, '').replace(/^0(?=7)/, '964')}${text ? `?text=${encodeURIComponent(text)}` : ''}`

/** What a customer types → the international form for SMS: 0750 123 4567 → +9647501234567. null when it isn't a mobile number. */
export function toE164(input = '') {
  let d = input.replace(/[^\d+]/g, '')
  if (d.startsWith('+')) d = d.slice(1)
  else if (d.startsWith('00')) d = d.slice(2)
  else if (d.startsWith('0')) d = '964' + d.slice(1)
  else if (/^7\d{9}$/.test(d)) d = '964' + d
  return /^\d{10,15}$/.test(d) ? '+' + d : null
}

// 0750… → +964750…, so the call also works from a foreign SIM
export const telLink = (phone = OFFICE.phones[0]) => `tel:${phone.replace(/[^\d+]/g, '').replace(/^0(?=7)/, '+964')}`

/** A customer taps WhatsApp: show the list with the office numbers (components/WhatsAppSheet.jsx). The chat opens
 *  empty on purpose: the customer writes everything there. On a link, pass the click; the link stays as a fallback. */
export function askWhatsApp(e) {
  e?.preventDefault()
  window.dispatchEvent(new Event('srm-whatsapp'))
}

/** A customer taps Call office: the same small list, with both office numbers to call */
export function askCall(e) {
  e?.preventDefault()
  window.dispatchEvent(new Event('srm-call'))
}
