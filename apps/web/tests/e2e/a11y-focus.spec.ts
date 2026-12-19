import { expect, test, type Page } from '@playwright/test'
import { ready, unnamedControls, walk } from './a11y'
import { signIn } from './helpers'
import { controlBundle, violations } from './language'

// A11Y-1, A11Y-2 on whole pages: every control reached by keyboard in order (WCAG 2.1.2, 2.4.3), never under
// the header or the failure notice (2.4.11), with a focus indicator that is painted (2.4.7), and named (4.1.2).
// The notice over the grown-up screens in every state is walked in notice-focus.spec.
test.use({ serviceWorkers: 'block' })

const STAYING = { width: 1280, height: 720 }
const ZOOMED = { width: 320, height: 256 }

/** The public, child and grown-up pages, reached in one visit through the header's own links. */
async function visit(
  page: Page,
  locale: string,
  each: (name: string) => Promise<void>,
) {
  await page.goto(`/${locale}/stories`)
  const card = page.getByTestId('content-card').first()
  await ready(page, locale, card)
  await each('stories')
  // the walk is about a story that opens: skip a premium card that is shut for this device (SUB-2)
  await page
    .getByTestId('content-card')
    .filter({ hasNot: page.locator('[data-locked="true"]') })
    .first()
    .click()
  await ready(page, locale, page.getByTestId('story-reader'))
  await each('story')
  await page.locator(`.wv-nav a[href="/${locale}/games"]`).click()
  await page.locator('a[href$="/games/animal-memory-match"]').click()
  await ready(page, locale, page.getByTestId('game-view'))
  await each('game')
  await page.locator(`.wv-nav a[href="/${locale}/parents"]`).click()
  await ready(page, locale, page.getByTestId('parent-gate'))
  await each('parents')
}

// Languages with the shortest and the tallest left-to-right header, and right to left.
for (const viewport of [STAYING, ZOOMED])
  for (const locale of ['en', 'ml', 'ar']) {
    const at = `${locale} @ ${viewport.width}x${viewport.height}`
    test(`the keyboard on public, child and grown-up pages: ${at}`, async ({
      page,
      browserName,
    }) => {
      // One long, unchanged walk of four pages, forwards and backwards. WebKit needs about 1.1 minutes for it on a
      // developer machine and nearly twice that on CI, against 42 to 52 seconds elsewhere: the allowance is
      // tripled for this engine only, the walk and its assertions are untouched.
      test.slow(browserName === 'webkit', 'a long walk, slower in WebKit')
      await page.setViewportSize(viewport)
      await visit(page, locale, async () => {
        await walk(page, browserName, { indicator: true })
        // backwards is where a header that stays at the top gets in the way
        await walk(page, browserName, { backwards: true })
      })
    })
  }

for (const viewport of [STAYING, ZOOMED])
  for (const locale of ['en', 'ar']) {
    const at = `${locale} @ ${viewport.width}x${viewport.height}`
    test(`the keyboard on the grown-up account screens: ${at}`, async ({
      browser,
      browserName,
    }) => {
      test.slow(
        browserName === 'webkit',
        'four walks and a sign-in, slower in WebKit',
      )
      const context = await browser.newContext({
        viewport,
        locale,
        serviceWorkers: 'block',
      })
      const page = await context.newPage()
      await page.goto('/parent')
      await ready(page, locale, page.getByTestId('sign-in'))
      for (const backwards of [false, true])
        await walk(page, browserName, { backwards, indicator: !backwards })
      await signIn(page)
      await ready(page, locale, page.getByTestId('profile-item'))
      await page.getByTestId('delete-account-input').fill('DELETE')
      for (const backwards of [false, true])
        await walk(page, browserName, { backwards, indicator: !backwards })
      await context.close()
    })
  }

test('the choice the keyboard has made and not applied is reachable, clear and visible', async ({
  page,
}) => {
  for (const viewport of [STAYING, ZOOMED]) {
    await page.setViewportSize(viewport)
    await page.goto('/en/stories')
    await ready(page, 'en', page.getByTestId('content-card').first())
    const select = page.getByTestId('ui-language')
    await select.focus()
    await page.keyboard.press('ArrowDown')
    const apply = page.getByTestId('ui-language-apply')
    await expect(apply).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(apply).toBeFocused()
    await expect(apply).toBeInViewport({ ratio: 1 })
    await expect(apply).toHaveAccessibleName('Change language')
    expect((await unnamedControls(page)).unnamed).toEqual([])
    expect(await violations(page)).toEqual([])
  }
})

// WCAG 4.1.2, and axe in the sizes and states the other audits do not visit (they scan the default window): every
// control the browser offers has a name, on every kind of page, at 400% zoom.
for (const locale of ['en', 'ar'])
  test(`names and axe at 400% zoom: ${locale}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: ZOOMED,
      locale,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    })
    const page = await context.newPage()
    const check = async (where: string) => {
      const { unnamed, controls } = await unnamedControls(page)
      expect(controls, `${where}: controls found`).toBeGreaterThan(2)
      expect(unnamed, where).toEqual([])
      expect(await violations(page), where).toEqual([])
    }
    await visit(page, locale, check)
    await controlBundle(page, 'hi', 'abort')
    await page.getByTestId('ui-language').selectOption('hi')
    await expect(page.getByTestId('language-load-error')).toBeVisible()
    await check('failed download')
    await page.goto('/parent')
    await ready(page, locale, page.getByTestId('sign-in'))
    await check('sign in')
    await signIn(page)
    await ready(page, locale, page.getByTestId('profile-item'))
    await page.getByTestId('delete-profile').click()
    await check('account')
    await context.close()
  })
