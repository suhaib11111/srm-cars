import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig(({ mode }) => {
  // Same rule as src/data/api.js: no Supabase address → demo data. Only that one data file goes into the build.
  const demo = !loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL
  return {
  base: process.env.BASE_PATH || '/', // '/srm-cars/' on GitHub Pages, '/' everywhere else
  plugins: [react()],
  resolve: { alias: { '@data-source': fileURLToPath(new URL(demo ? './src/data/demo.js' : './src/data/real.js', import.meta.url)) } },
  // two pages: the car menu (index.html) and the staff page (staff.html) – same code and data
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        staff: fileURLToPath(new URL('./staff.html', import.meta.url)),
      },
    },
  },
  server: { host: true }, // also reachable from your phone on the same Wi-Fi
  }
})
