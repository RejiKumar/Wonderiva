import { expect, test } from '@playwright/test'

// NFR-3: usable on a slow connection. Chromium only (CDP throttling). Throughput ~ "Slow 4G".
test.skip(({ browserName }) => browserName !== 'chromium', 'CDP only')

test('home becomes usable on a throttled connection', async ({ page }) => {
  test.setTimeout(180_000)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 400,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (400 * 1024) / 8,
  })
  const t0 = Date.now()
  await page.goto('/en')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const shell = Date.now() - t0
  // Content is NOT awaited: the e2e build loads an in-browser Postgres (multi-MB WASM) that production
  // does not ship, so content timing here would be unrepresentative. Production content latency is
  // unverified until a staging Supabase exists (see docs/known-limitations.md).
  console.log(`slow-network: shell ${shell} ms`)
  // Informational budget; the app shell must not take longer than 30 s at 400 kbps.
  expect(shell).toBeLessThan(30_000)
})
