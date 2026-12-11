import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the API runs on :5000; the proxy keeps everything same-origin so the auth cookie just works.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:5000' } },
})
