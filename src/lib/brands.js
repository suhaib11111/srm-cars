import { asset } from './asset'
// Brand and model from a car name like "Mercedes-Benz S-Class 2023" or "Range Rover Sport 2023".
const MULTI = ['Range Rover', 'Land Rover', 'Mercedes-Benz', 'Alfa Romeo', 'Aston Martin', 'Rolls-Royce']

export function splitName(name = '') {
  const year = (name.match(/(19|20)\d{2}$/) || [])[0]
  const noYear = year ? name.replace(/\s*(19|20)\d{2}$/, '') : name
  const multi = MULTI.find((b) => noYear.toLowerCase().startsWith(b.toLowerCase()))
  const brand = multi || noYear.split(' ')[0]
  const model = noYear.slice(brand.length).trim()
  return {
    year: year ? +year : null,
    full: noYear,                                            // "Mercedes-Benz S-Class"
    brand: brand.replace('Mercedes-Benz', 'Mercedes').toUpperCase(), // "MERCEDES"
    model: model || brand,                                   // "S-Class"
  }
}

/** Our own photos in /cars/ have a small copy (-sm) for lists; big one for the details page. */
export function imgProps(url, sizes = '(max-width: 480px) 62vw, 300px') {
  if (!url) return null
  if (url.startsWith('/cars/') && url.endsWith('.webp')) {
    const big = asset(url), sm = big.replace(/\.webp$/, '-sm.webp')
    return { src: sm, srcSet: `${sm} 640w, ${big} 1200w`, sizes, 'data-fade': '', decoding: 'async' }
  }
  return { src: asset(url), 'data-fade': '', decoding: 'async' }
}
