// SRM CARS office details (the real ones, from the owner, 2 Dec 2026).
export const OFFICE = {
  name: 'SRM CARS office',
  address: 'Erbil',                 // shown next to the map; add the street when the owner gives it
  phones: ['0750 471 0017', '0770 471 0017'], // the call buttons
  whatsapp: '9647504710017',        // international number, digits only, for wa.me links
  maps: 'https://maps.google.com/?q=36.2025510,43.9599641', // the office pin
  freeCancelHours: 24,              // free cancellation until this many hours before pick-up
}

export const waLink = (text = '', number = OFFICE.whatsapp) =>
  `https://wa.me/${number.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`

// 0750… → +964750…, so the call also works from a foreign SIM
export const telLink = (phone = OFFICE.phones[0]) => `tel:${phone.replace(/[^\d+]/g, '').replace(/^0(?=7)/, '+964')}`
