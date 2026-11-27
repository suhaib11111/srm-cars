import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: process.env.BASE_PATH || '/', // '/srm-cars/' on GitHub Pages, '/' everywhere else
  plugins: [react()],
  server: { host: true }, // also reachable from your phone on the same Wi-Fi
})
