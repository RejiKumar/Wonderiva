import { expect, test } from '@playwright/test'

test('app shell loads, redirects to a language-prefixed home and shows the hero', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page).toHaveURL(/\/(en|ta|ml|hi|ar|es|fr|ja|zh)$/)
  await expect(page.getByTestId('hero')).toBeVisible({ timeout: 30_000 })
  await expect(
    page.getByRole('link', { name: /WONDERIVA/ }).first(),
  ).toBeVisible()
})
