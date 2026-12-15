import { expect, test } from '@playwright/test'

const widths = [360, 768, 1280]
for (const width of widths) {
  test(`home renders every section without horizontal scroll @${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/en')
    await expect(page.getByTestId('hero')).toBeVisible({ timeout: 30_000 })
    // Six shelves: "recommended" and "recent" repeated the others and "cultures" held one card (redesign, 2026-12-16).
    for (const id of [
      'stories',
      'songs',
      'games',
      'world',
      'memories',
      'create',
    ]) {
      await expect(page.getByTestId(`home-${id}`)).toBeVisible()
    }
    await expect(
      page.getByTestId('home-stories').getByTestId('content-card').first(),
    ).toBeVisible()
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(1)
  })
}
