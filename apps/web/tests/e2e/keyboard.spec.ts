import { expect, test, type Page } from '@playwright/test'

// A11Y-1/2: the product is fully operable with the keyboard alone, and focus is always visible.

async function focusedInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body) return null
    const cs = getComputedStyle(el)
    return {
      tag: el.tagName.toLowerCase(),
      text: (el.textContent || el.getAttribute('aria-label') || '')
        .trim()
        .slice(0, 30),
      outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0,
      shadow: cs.boxShadow !== 'none',
    }
  })
}

test('skip link is first, becomes visible, and moves focus to main', async ({
  page,
  browserName,
}) => {
  // Safari/WebKit does not Tab to links unless the user enables it (Option+Tab), so this check is Chromium/Firefox only.
  test.skip(
    browserName === 'webkit',
    'WebKit skips links when tabbing by default',
  )
  await page.goto('/en')
  await expect(page.locator('.wv-skip')).toBeAttached()
  await page.keyboard.press('Tab')
  const first = await focusedInfo(page)
  expect(first?.tag).toBe('a')
  const box = await page.locator('.wv-skip').boundingBox()
  expect(box && box.y >= 0 && box.height > 0).toBeTruthy()
  await page.keyboard.press('Enter')
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.id))
    .toBe('main')
})

test('every tab stop on home shows a visible focus indicator', async ({
  page,
}) => {
  await page.goto('/en')
  await expect(page.getByTestId('content-card').first()).toBeVisible()
  const bad: string[] = []
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    const f = await focusedInfo(page)
    if (!f) continue
    if (!f.outline && !f.shadow) bad.push(`${f.tag}:${f.text}`)
  }
  expect(bad).toEqual([])
})

test('keyboard-only journey: open a story, read to the end, return', async ({
  page,
}) => {
  await page.goto('/en/stories')
  await expect(page.getByTestId('content-card').first()).toBeVisible()
  // a story that opens: a premium card is shut for a device with no subscription (SUB-2)
  const card = page
    .getByTestId('content-card')
    .filter({ hasNot: page.locator('[data-locked="true"]') })
    .first()
  await card.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('h1')).toBeVisible()
  const next = page.getByRole('button', { name: /next/i })
  await expect(next).toBeVisible()
  for (let i = 0; i < 12; i++) {
    if (!(await next.isVisible().catch(() => false))) break
    await next.focus()
    await page.keyboard.press('Enter')
  }
  await expect(page.getByTestId('story-end')).toBeVisible()
})

test('language select and filters work from the keyboard', async ({ page }) => {
  await page.goto('/en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  const select = page.getByTestId('ui-language')
  await select.focus()
  await page.keyboard.press('ArrowDown')
  // moving the selector is not yet a change (WCAG 3.2.2) ...
  await expect(select).not.toHaveValue('en')
  const chosen = await select.inputValue()
  await expect(page).toHaveURL(/\/en$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(select).toBeFocused()
  // ... pressing Enter is
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/${chosen}$`))
  await expect(page.locator('html')).toHaveAttribute('lang', chosen)
})

test('parent gate is keyboard-operable', async ({ page }) => {
  await page.goto('/en/parents')
  const answer = page.getByRole('textbox')
  await answer.focus()
  await page.keyboard.type('0')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toBeVisible()
})
