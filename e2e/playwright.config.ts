import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests run against a PRODUCTION build of the app with its own
 * database (`<name>_e2e`, recreated right before the server starts). That way the strict
 * Content Security Policy and the bundled assets are what is being tested.
 */
const root = fileURLToPath(new URL('..', import.meta.url))
const port = Number(process.env.E2E_PORT ?? 3410)
const baseURL = `http://localhost:${port}`

// Connection strings of the e2e database (does not touch the database).
const urls = JSON.parse(
  execSync('pnpm exec tsx --tsconfig tsconfig.tools.json scripts/e2e-db.ts --print', {
    cwd: root,
    encoding: 'utf8',
  })
    .trim()
    .split('\n')
    .pop()!,
) as { adminUrl: string; appUrl: string }

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Playwright starts the web server before any global setup, so the
    // database is prepared as part of the same command.
    command:
      'pnpm exec tsx --tsconfig tsconfig.tools.json scripts/e2e-db.ts && pnpm build && node --env-file=.env .output/server/index.mjs',
    cwd: root,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      NODE_ENV: 'production',
      PORT: String(port),
      NITRO_PORT: String(port),
      APP_URL: baseURL,
      DATABASE_URL: urls.appUrl,
      DATABASE_ADMIN_URL: urls.adminUrl,
      DEMO_MODE: 'true',
      // The tests sign in many times from one address.
      AUTH_RATE_LIMIT_MAX: '1000',
      AI_DEFAULT_PROVIDER: 'mock',
      // Slow enough to see the answer being written and to stop it.
      AI_MOCK_STREAM_DELAY_MS: '40',
      STORAGE_FS_PATH: '.data/storage-e2e',
      // The news test serves a feed on this machine (e2e/tests/news.spec.ts).
      NEWS_FETCH_PRIVATE_HOSTS: '127.0.0.1',
    },
  },
})
