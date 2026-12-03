// SRM CARS office details (the real ones, from the owner, 2 Dec 2026).
export const OFFICE = {
  name: 'SRM CARS office',
  address: 'Erbil',                 // shown next to the map; add the street when the owner gives it
  phones: ['0750 471 0017', '0770 471 0017'], // both for calls and for WhatsApp
  testWhatsApp: ['0750 407 9893'],  // TEST number, only in the WhatsApp list: make this [] before launch
  maps: 'https://maps.google.com/?q=36.2025510,43.9599641', // the office pin
  freeCancelHours: 24,              // free cancellation until this many hours before pick-up
}

// 0750… → 964750… (wa.me needs the international number, digits only)
export const waLink = (text = '', number = OFFICE.phones[0]) =>
  `https://wa.me/${number.replace(/\D/g, '').replace(/^0(?=7)/, '964')}${text ? `?text=${encodeURIComponent(text)}` : ''}`

// 0750… → +964750…, so the call also works from a foreign SIM
export const telLink = (phone = OFFICE.phones[0]) => `tel:${phone.replace(/[^\d+]/g, '').replace(/^0(?=7)/, '+964')}`

/** A customer taps WhatsApp: show the list with the office numbers (components/WhatsAppSheet.jsx).
 *  On a link, pass the click too, so the link itself stays as a fallback.
 *  order: renting a car → the list also asks where they want it (office / delivery + location) and anything else. */
export function askWhatsApp(text = '', e, order = false) {
  e?.preventDefault()
  window.dispatchEvent(new CustomEvent('srm-whatsapp', { detail: { text, order } }))
}
