import { expect, test, type Page } from '@playwright/test'
import { signIn } from './helpers'
import {
  accountRow,
  controlBundle,
  expectActionsReachable,
  expectShown,
  noSidewaysScroll,
  strings,
} from './language'

// I18N-9 in real browsers: the test decides when each language download finishes or fails.
// The service worker is blocked so downloads can be controlled; the offline case is in pwa.spec.
test.use({ serviceWorkers: 'block', locale: 'en-US' })

const choose = (page: Page, code: string) =>
  page.getByTestId('ui-language').selectOption(code)
const notice = (page: Page) => page.getByTestId('language-load-error')
const failure = (shown: string, failed: string) =>
  strings(shown).common.languageFailed.replace('{{language}}', failed)
const unhandled = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  return errors
}

test('A-1 a slow earlier choice never replaces English chosen after it', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'hold')
  await choose(page, 'ml')
  await ml.requested()
  await choose(page, 'en')
  await ml.release()
  await expect(page).toHaveURL(/\/en\/parents$/)
  await expectShown(page, 'en')
})

test('A-1 a slow earlier choice never replaces a faster later one', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'hold')
  const ta = await controlBundle(page, 'ta', 'hold')
  await choose(page, 'ml')
  await ml.requested()
  await choose(page, 'ta')
  await ta.release()
  await expectShown(page, 'ta')
  await ml.release()
  await expect(page).toHaveURL(/\/ta\/parents$/)
  await expectShown(page, 'ta')
})

test('A-3 the old language stays whole until the new one, right to left, arrives', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const ar = await controlBundle(page, 'ar', 'hold')
  await choose(page, 'ar')
  await ar.requested()
  const select = page.getByTestId('ui-language')
  await expect(select).toHaveValue('ar')
  await expect(select).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('.wv-nav a').first()).toHaveText(
    strings('en').nav.home,
  )
  await ar.release()
  await expect(select).toHaveAttribute('aria-busy', 'false')
  await expectShown(page, 'ar')
})

test('A-6 Back during a download ends in the language gone back to', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'hold')
  await choose(page, 'ml')
  await ml.requested()
  await page.goBack()
  await ml.release()
  await expect(page).toHaveURL(/\/en\/parents$/)
  await expectShown(page, 'en')
})

test('A-6 leaving for the account area keeps its language', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'hold')
  await choose(page, 'ml')
  await ml.requested()
  // as a link inside the app would: same document
  await page.evaluate(() => {
    history.pushState({}, '', '/parent')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByTestId('sign-in')).toBeVisible()
  await ml.release()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('A-4, A-5 a failed download is reported, and Try again needs no reload', async ({
  page,
}) => {
  const errors = unhandled(page)
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'abort')
  await page.evaluate(() => ((window as { marker?: number }).marker = 1))
  await choose(page, 'ml')
  await expect(notice(page).locator('p')).toHaveText(failure('en', 'മലയാളം'))
  await expect(page).toHaveURL(/\/ml\/parents$/)
  await expectShown(page, 'en')

  ml.set('pass')
  await page.getByTestId('language-retry').click()
  await expectShown(page, 'ml')
  await expect(notice(page)).toHaveCount(0)
  expect(
    await page.evaluate(() => (window as { marker?: number }).marker),
  ).toBe(1)
  expect(errors).toEqual([])
})

test('A-5 a missing file can be chosen again without a reload', async ({
  page,
}) => {
  const errors = unhandled(page)
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'missing')
  await choose(page, 'ml')
  await expect(notice(page)).toBeVisible()
  ml.set('pass')
  await choose(page, 'en')
  await expect(notice(page)).toHaveCount(0)
  await choose(page, 'ml')
  await expectShown(page, 'ml')
  expect(errors).toEqual([])
})

test('A-10, A-5 a first visit that fails shows English, and Reload recovers', async ({
  page,
}) => {
  const ml = await controlBundle(page, 'ml', 'abort')
  await page.goto('/ml/parents')
  await expect(notice(page)).toBeVisible()
  await expectShown(page, 'en')
  ml.set('pass')
  await page.getByTestId('language-reload').click()
  await expectShown(page, 'ml')
  await expect(notice(page)).toHaveCount(0)
})

test('A-4 the notice fits a narrow screen, left to right and right to left', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  for (const [shown, failed] of [
    ['ta', 'ml'],
    ['ml', 'ta'],
    ['ar', 'ml'],
  ] as const) {
    await page.unrouteAll()
    await page.goto(`/${shown}/parents`)
    await expectShown(page, shown)
    await controlBundle(page, failed, 'abort')
    // Some pages already scroll sideways at this width (R-21): the notice must not add to it.
    const before = await noSidewaysScroll(page)
    await choose(page, failed)
    await expectActionsReachable(page)
    expect(await noSidewaysScroll(page)).toBe(before)
    expect(
      await notice(page).evaluate(
        (el) =>
          [el, ...el.querySelectorAll('p, button')].filter(
            (e) => e.scrollWidth > e.clientWidth + 1,
          ).length,
      ),
    ).toBe(0)
  }
})

test('A-8 account area: a slow earlier choice is neither shown nor saved', async ({
  page,
}) => {
  await signIn(page)
  const account = await accountRow(page, {
    language: 'en',
    language_selected_at: null,
  })
  const ml = await controlBundle(page, 'ml', 'hold')
  const select = page.getByTestId('language-select')
  await select.selectOption('ml')
  await ml.requested()
  expect(account.writes).toEqual([])
  await select.selectOption('en')
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('en').parentArea.languageSaved,
  )
  await ml.release()
  await expect(select).toHaveValue('en')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  expect(account.writes).toEqual(['en'])
})

test('A-8 account area: a language that fails to load is not saved until it is shown', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await signIn(page)
  const account = await accountRow(page, {
    language: 'en',
    language_selected_at: null,
  })
  const ml = await controlBundle(page, 'ml', 'abort')
  const select = page.getByTestId('language-select')
  await select.selectOption('ml')
  await expect(notice(page)).toBeVisible()
  await expectActionsReachable(page)
  expect(await noSidewaysScroll(page)).toBe(0)
  await expect(select).toHaveValue('en')
  await expect(page.getByTestId('language-saved')).toHaveCount(0)
  expect(account.writes).toEqual([])

  ml.set('pass')
  await page.getByTestId('language-retry').click()
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('ml').parentArea.languageSaved,
  )
  await expect(select).toHaveValue('ml')
  expect(account.writes).toEqual(['ml'])
})
