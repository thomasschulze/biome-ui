import { defineConfig, devices } from '@playwright/test'
import { launchArgs } from './scripts/browser.ts'

const port = 4180

export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // Software rendering uses several cores for each page.
  workers: process.env.CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chromium',
    viewport: { width: 1180, height: 760 },
    baseURL: `http://localhost:${port}`,
    launchOptions: { args: launchArgs },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'webgpu', metadata: { backend: 'WebGPU' } },
    { name: 'webgl', metadata: { backend: 'WebGL2' } },
  ],
  webServer: {
    command: `npx vite build --mode test && npx vite preview --outDir dist-test --port ${port} --strictPort --bypass-lock`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
})
