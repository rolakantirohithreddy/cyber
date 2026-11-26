import { defineConfig } from '@playwright/test'

const existingServer = process.env.KRONOS_TEST_BASE_URL
const localAddress = 'http://127.0.0.1:4178'
const apiBase = process.env.KRONOS_API_BASE_URL || 'http://127.0.0.1:8000'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/browser.spec.ts',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: existingServer || localAddress,
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' },
    colorScheme: 'light',
    timezoneId: 'UTC',
    locale: 'en-US',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.KRONOS_CHROMIUM_PATH
      ? { executablePath: process.env.KRONOS_CHROMIUM_PATH }
      : {},
  },
  webServer: existingServer
    ? undefined
    : {
        command:
          'npm run build && npm run preview -- --host 127.0.0.1 --port 4178 --strictPort',
        timeout: 120_000,
        url: localAddress,
        reuseExistingServer: false,
        env: {
          VITE_WORKSPACE_MODE: 'connected',
          VITE_API_BASE_URL: apiBase,
        },
      },
})
