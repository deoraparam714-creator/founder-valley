import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './', // relative asset paths so the build runs from any folder or static host
  plugins: [react(), tailwindcss()],
  server: { open: false },
})
