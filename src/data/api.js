// The screens call `api.something()` and don't care where the data comes from:
// - with a .env file (Supabase keys) → real database (./real.js)
// - without one → demo data kept in this browser (./demo.js)
import * as demo from './demo'
import * as real from './real'

export const isDemo = !import.meta.env.VITE_SUPABASE_URL
const api = isDemo ? demo : real
export default api
