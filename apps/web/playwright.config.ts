import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 3,
  timeout: 90_000,
  expect: { timeout: 30_000 },
  // On CI the failed tests are also named in the run's annotations, which can be read without the job log.
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Cross-engine coverage of the core journeys (Playwright WebKit approximates, but is not, Safari).
    {
      name: 'firefox',
      // The in-browser Postgres (WASM) cold-starts slowly in this engine: allow headroom.
      timeout: 180_000,
      expect: { timeout: 90_000 },
      use: { ...devices['Desktop Firefox'] },
      testMatch:
        /(journeys|keyboard|bidi|account-narrow|language-switch|saved-language|language-recovery|notice-focus|a11y-reflow|a11y-focus|a11y-keyboard|voice|voice-clips|subscription)\.spec\.ts/,
    },
    {
      name: 'webkit',
      // The in-browser Postgres (WASM) cold-starts slowly in this engine: allow headroom.
      timeout: 180_000,
      expect: { timeout: 90_000 },
      use: { ...devices['Desktop Safari'] },
      testMatch:
        /(journeys|keyboard|bidi|account-narrow|language-switch|saved-language|language-recovery|notice-focus|a11y-reflow|a11y-focus|a11y-keyboard|voice|subscription)\.spec\.ts/,
    },
    {
      // The recorded-story playback in WebKit, apart so that it alone may be run again once: on CI's Linux the engine
      // has closed its browser, or stopped answering, in one story of a run (a different one each time, never on a
      // developer's machine). A story that fails twice still fails; every assertion is the same as in the other engines.
      name: 'webkit-playback',
      retries: 1,
      timeout: 180_000,
      expect: { timeout: 90_000 },
      use: { ...devices['Desktop Safari'] },
      testMatch: /voice-clips\.spec\.ts/,
    },
  ],
  webServer: {
    command:
      'npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // Fake local Supabase env (design D10): points at 127.0.0.1, never a real
    // project. Tests that need a session intercept /auth/v1 + /rest/v1.
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'fake-anon-key-for-e2e',
    },
  },
})
