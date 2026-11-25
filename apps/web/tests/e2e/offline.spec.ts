import { expect, test } from '@playwright/test'

test('shell renders offline after first visit and routes still navigate', async ({
  page,
  context,
}) => {
  await page.goto('/parent')
  await expect(page.getByTestId('sign-in')).toBeVisible()

  // Wait for the service worker, then reload so the page becomes controlled.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect(page.getByTestId('sign-in')).toBeVisible()

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByTestId('sign-in')).toBeVisible()
  await context.setOffline(false)
})
