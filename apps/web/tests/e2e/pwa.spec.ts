import { expect, test, type Page, type Request } from '@playwright/test'

test('manifest is valid and the service worker activates', async ({ page }) => {
  await page.goto('/')

  // Manifest: name, start URL, icons of installable size.
  const manifestHref = await page
    .locator('link[rel="manifest"]')
    .getAttribute('href')
  expect(manifestHref).toBeTruthy()
  const manifest = (await (await page.request.get(manifestHref!)).json()) as {
    name?: string
    start_url?: string
    icons?: { src: string; sizes?: string }[]
  }
  expect(manifest.name).toBe('WONDER')
  expect(manifest.start_url).toBe('/')
  expect(manifest.icons?.length).toBeGreaterThan(0)
  const maxIcon = Math.max(
    ...(manifest.icons ?? []).map((i) => parseInt(i.sizes ?? '0', 10)),
  )
  expect(maxIcon).toBeGreaterThanOrEqual(192)

  // Service worker reaches the activated state (installability criterion).
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration()
          return reg?.active?.state ?? null
        }),
      { timeout: 30_000 },
    )
    .toBe('activated')
})

// I18N-9: language bundles are precached, so an installed app switches language without a network.
test('an installed app switches language offline', async ({
  page,
  context,
}) => {
  await page.goto('/en/parents')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true)
  await context.setOffline(true)
  await page.getByTestId('ui-language').selectOption('ml')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ml')
  await expect(page.getByTestId('language-load-error')).toHaveCount(0)
  await page.getByTestId('ui-language').selectOption('ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
})

test('all network requests during load are first-party', async ({ page }) => {
  const origins = new Set<string>()
  const onRequest = (req: Request) => origins.add(new URL(req.url()).origin)
  page.on('request', onRequest)
  await page.goto('/')
  await expect(page.getByTestId('hero')).toBeVisible()
  page.off('request', onRequest)

  const allowed = new Set([page.url().split('/').slice(0, 3).join('/')])
  for (const origin of origins) {
    expect(allowed.has(origin), `third-party origin requested: ${origin}`).toBe(
      true,
    )
  }
})

test('no third-party scripts in the built page', async ({
  page,
}: {
  page: Page
}) => {
  await page.goto('/')
  const srcs = await page.evaluate(() =>
    [...document.querySelectorAll('script[src]')].map(
      (s) => (s as HTMLScriptElement).src,
    ),
  )
  expect(srcs.length).toBeGreaterThan(0)
  const origin = new URL(page.url()).origin
  for (const src of srcs) expect(new URL(src).origin).toBe(origin)
})
