// The screens call `api.something()` and don't care where the data comes from:
// - with a .env file (Supabase keys) → real database (./real.js)
// - without one → demo data kept in this browser (./demo.js)
// The build picks the file (vite.config.js '@data-source'), so a visitor never downloads the other one.
import * as source from '@data-source'

export const isDemo = !import.meta.env.VITE_SUPABASE_URL
const api = source
export default api
