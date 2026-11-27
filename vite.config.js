import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  base: process.env.BASE_PATH || '/', // '/srm-cars/' on GitHub Pages, '/' everywhere else
  plugins: [react()],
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
})
