import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'safari16', chunkSizeWarningLimit: 700,
    // Keep the 3D engine cacheable when a room model changes.
    rolldownOptions: { output: { codeSplitting: { groups: [
      { name: 'planner', test: /[\\/]index\.html$/ },
      { name: 'three', test: /node_modules[\\/]three[\\/]/ },
    ] } } },
  },
  test: { include: ['tests/**/*.test.ts'] },
})
