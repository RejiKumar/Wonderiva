import { expect, test } from '@playwright/test'

// SEO-1 / I18N-7: metadata the crawler sees after render (client-side SEO, ADR-005).
test('home has canonical, 10 hreflang alternates, WebSite JSON-LD and is indexable', async ({
  page,
}) => {
  await page.goto('/ta')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    /\/ta$/,
  )
  await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(10)
  await expect(
    page.locator('link[rel=alternate][hreflang=x-default]'),
  ).toHaveAttribute('href', /\/en$/)
  await expect(page.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    'index,follow',
  )
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ??
      '{}',
  )
  expect(ld['@type']).toBe('WebSite')
  expect(ld.inLanguage).toBe('ta')
})

test('item page has structured data; unknown pages and admin are noindex', async ({
  page,
}) => {
  await page.goto('/en/songs')
  await page
    .getByTestId('content-card')
    .filter({ hasText: 'Little Star Lullaby' })
    .click()
  await expect(page.locator('h1')).toBeVisible()
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent()) ??
      '{}',
  )
  expect(ld['@type']).toBe('MusicRecording')
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
    'href',
    /\/en\/songs\/little-star-lullaby$/,
  )

  await page.goto('/en/no-such-page')
  await expect(page.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex',
  )
  await page.goto('/en/admin')
  await expect(page.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    'noindex',
  )
})
