// The app can live at the site root (local, Cloudflare) or in a folder (GitHub Pages: /srm-cars/).
// BASE is '' or '/srm-cars'. asset('/cars/x.webp') → '/srm-cars/cars/x.webp'; full URLs (Supabase storage, data:) stay as they are.
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '')

export const asset = (u) => (typeof u === 'string' && u.startsWith('/') && !u.startsWith('//') ? BASE + u : u)

/** The app's own address, e.g. https://suhaib11111.github.io/srm-cars – for share links and sign-in redirects. */
export const appUrl = (path = '') => window.location.origin + BASE + path

/** The staff page (its own HTML page, same data as the car menu). staffPage('/admin/cars') → …/staff.html#/admin/cars */
export const staffPage = (route = '') => BASE + '/staff.html' + (route ? '#' + route : '')
/** The customer app (the car menu) */
export const carMenu = (route = '/') => BASE + route
