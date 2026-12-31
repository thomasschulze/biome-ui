import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // three is large on its own; the limit only watches for what comes on top.
  build: {
    chunkSizeWarningLimit: 1800,
    // `vite build --mode test` adds the page that the browser tests need beside the demo.
    ...(mode === 'test' && { outDir: 'dist-test', rolldownOptions: { input: ['index.html', 'tests/bench/index.html'] } }),
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
}))
