import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // three is large on its own; the limit only watches for what comes on top.
  build: { chunkSizeWarningLimit: 1000 },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
