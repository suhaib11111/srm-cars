// SRM CARS office details – change these to the real ones.
export const OFFICE = {
  name: 'SRM CARS office',
  address: '60m Street, Erbil',
  phone: '+964 750 000 0000',       // shown on "Call office"
  whatsapp: '9647500000000',        // international number, digits only, for wa.me links
  maps: 'https://maps.google.com/?q=Erbil',
  freeCancelHours: 24,              // free cancellation until this many hours before pick-up
}

export const waLink = (text = '', number = OFFICE.whatsapp) =>
  `https://wa.me/${number.replace(/\D/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`

export const telLink = (phone = OFFICE.phone) => `tel:${phone.replace(/[^\d+]/g, '')}`
