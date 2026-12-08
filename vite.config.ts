import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { alphaTab } from '@coderline/alphatab-vite';

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react(), alphaTab()],
})
