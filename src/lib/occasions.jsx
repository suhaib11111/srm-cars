// "Rent for" occasions (Home row + Special occasions screens). `tag` matches cars.occasions in the database.
export const OCCASIONS = [
  {
    key: 'wedding', img: '/occasions/wedding.webp', tag: 'Wedding', label: 'Wedding', name: 'Wedding cars', line: 'Decorated cars, drivers and convoys', from: 70, top: true,
    d: 'M9 19a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM15 19a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM10 6l2-3 2 3',
    intro: 'Arrive in style. Every wedding car is washed, polished and decorated before it reaches you.',
    packages: [
      ['Classic', '$70 / day', 'Clean sedan with ribbons and flowers. You drive.'],
      ['Luxury with driver', '$180 / day', 'Mercedes E-Class or Land Cruiser, fresh flowers, driver for 6 hours.'],
      ['VIP convoy', '$450 / day', 'Bride car + 3 matching cars, all decorated, 4 drivers in suits.'],
    ],
    includes: ['Full wash and polish the same day', 'Decoration put on and taken off by us', 'Free delivery to the hall or your home'],
  },
  { key: 'selfdrive', img: '/cars/toyota-camry-sm.webp', tag: 'Self-drive', label: 'Self-drive', d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 14.5V21M9.5 12H3M14.5 12H21' },
  {
    key: 'driver', img: '/cars/mercedes-s-class-sm.webp', tag: 'With driver', label: 'With driver', name: 'Rent with a driver', line: 'By the hour or full day', from: 40,
    d: 'M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0M8 6h8',
    intro: 'A friendly, licensed driver who knows Erbil and the region. You just sit back.',
    packages: [
      ['4 hours', '$40 + car', 'Shopping, meetings, a few stops in the city.'],
      ['8 hours', '$70 + car', 'A full working day or a trip to another city.'],
      ['Full day · 12 hours', '$95 + car', 'Tours, events or VIP guests.'],
    ],
    includes: ['Driver, fuel and parking included', 'Waiting between stops is free', 'Clean car, water bottles inside'],
  },
  {
    key: 'airport', img: '/occasions/airport.webp', tag: 'Airport', label: 'Airport', name: 'Airport transfer', line: 'To or from Erbil Airport', from: 25,
    d: 'M2 16l20-7-2-2-7 2-5-5H6l3 6-4 1-2-2H2l1 4z',
    intro: 'Fixed price between Erbil International Airport and anywhere in the city. No surprises.',
    packages: [
      ['Sedan', '$25', 'Up to 3 people and 2 large bags.'],
      ['SUV', '$35', 'Up to 5 people and 4 large bags.'],
      ['Van', '$45', 'Up to 10 people, families and groups.'],
    ],
    includes: ['Driver waits at arrivals with your name', 'Flight tracking, free waiting if late', 'Help with luggage'],
  },
  {
    key: 'birthday', img: '/occasions/birthday.webp', tag: 'Birthday', label: 'Birthday', name: 'Birthday surprise', line: 'Balloons and a surprise', from: 60,
    d: 'M4 21v-8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8M2 21h20M7 11V8M12 11V8M17 11V8',
    intro: 'Surprise someone with a decorated car. We can deliver it to their door.',
    packages: [
      ['Surprise car', '$60 / day', 'Car with balloons and a "Happy Birthday" banner.'],
      ['Surprise + driver', '$110', 'Driver brings the car and drives the birthday person for 3 hours.'],
    ],
    includes: ['Balloons and banner in your colours', 'Delivered at the time you choose', 'Photo spot setup on request'],
  },
  {
    key: 'business', img: '/occasions/business.webp', tag: 'Business', label: 'Business', name: 'Business & monthly', line: 'Monthly price, invoices', from: 30,
    d: 'M3 7h18v13H3zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18',
    intro: 'For companies and long stays. Lower daily price the longer you keep the car.',
    packages: [
      ['1 week', '$38 / day', 'Save 15% compared to the daily price.'],
      ['1 month', '$30 / day', 'Save 30%, monthly invoice for your company.'],
    ],
    includes: ['Official invoice with company name', 'Free car swap for service', 'Maintenance included'],
  },
  {
    key: 'roadtrip', img: '/occasions/roadtrip.webp', tag: 'Road trip', label: 'Road trip', name: 'Road trip', line: 'Unlimited kilometres', from: 55,
    d: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
    intro: 'Duhok, Sulaymaniyah, the mountains: take the car anywhere in the Kurdistan Region.',
    packages: [
      ['3 days', '$55 / day', 'SUV with unlimited kilometres.'],
      ['5+ days', '$48 / day', 'Longer trip, lower price.'],
    ],
    includes: ['Unlimited kilometres', '24/7 phone help on the road', 'Free roadside help'],
  },
]

export const OCCASION_TAGS = OCCASIONS.map((o) => o.tag)

/** Line icon from an SVG path (the occasion icons from the design) */
export function PathIcon({ d, size = 24, stroke = 1.8 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
