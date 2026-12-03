import { asset } from './asset'
// "Rent for" occasions (Home row + Special occasions screens). `tag` matches cars.occasions in the database.
export const OCCASIONS = [
  {
    key: 'wedding', img: asset('/occasions/wedding.webp'), tag: 'Wedding', label: 'Wedding', name: 'Wedding cars', line: 'Decorated cars, drivers and convoys', from: 70, top: true,
    d: 'M9 19a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM15 19a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM10 6l2-3 2 3',
    intro: 'Arrive in style. Every wedding car is washed, polished and decorated before it reaches you.',
    packages: [
      ['Classic', '$70 / day', 'Clean sedan with ribbons and flowers. You drive.'],
      ['Luxury with driver', '$180 / day', 'Mercedes E-Class or Land Cruiser, fresh flowers, driver for 6 hours.'],
      ['VIP convoy', '$450 / day', 'Bride car + 3 matching cars, all decorated, 4 drivers in suits.'],
    ],
    includes: ['Full wash and polish the same day', 'Decoration put on and taken off by us', 'Free delivery to the hall or your home'],
  },
  { key: 'selfdrive', img: asset('/occasions/self-drive-2.webp'), tag: 'Self-drive', label: 'Self-drive', line: 'Pick a car and drive it yourself', d: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 14.5V21M9.5 12H3M14.5 12H21' },
  {
    key: 'driver', img: asset('/occasions/driver.webp'), tag: 'With driver', label: 'With driver', name: 'Rent with a driver', line: 'By the hour or full day', from: 40,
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
    key: 'airport', img: asset('/occasions/airport.webp'), tag: 'Airport', label: 'Airport', name: 'Explore Erbil', line: 'Land and get a car, with or without a driver',
    d: 'M2 16l20-7-2-2-7 2-5-5H6l3 6-4 1-2-2H2l1 4z',
    intro: 'Just landed in Erbil? Ask for a car and explore the city, with a driver or driving yourself.',
    packages: [ // no prices here: self-drive = the car's own price, the driver's price is agreed on WhatsApp
      ['Self-drive', '', 'Take the car and explore Erbil on your own.'],
      ['With driver', '', 'A driver takes you around the city. You just sit back.'],
    ],
    includes: ['Clean car', 'Pick it up at the office or have it delivered'],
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
