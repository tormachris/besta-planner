import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'safari16', chunkSizeWarningLimit: 700 },
  test: { include: ['tests/**/*.test.ts'] },
})
