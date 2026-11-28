import { expect, test, type Page } from '@playwright/test'
import { signIn } from './helpers'
import {
  accountRow,
  controlBundle,
  expectActionsReachable,
  expectShown,
  noSidewaysScroll,
  settled,
  strings,
  violations,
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

/** The account area of a grown-up whose saved language is Spanish, with saves answered by the test. */
async function spanishArea(page: Page) {
  const account = await accountRow(page, {
    language: 'es',
    language_selected_at: '2026-11-27T10:00:00.000Z',
  })
  await signIn(page)
  await expectArea(page, 'es')
  return { account, answer: account.holdWrites() }
}

/** The whole account screen, its address and its selector agree on one language. */
async function expectArea(page: Page, code: string) {
  await expect(page).toHaveURL(/\/parent$/)
  await expect(page.locator('html')).toHaveAttribute('lang', code)
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    strings(code).parentArea.title,
  )
  await expect(page.getByTestId('language-select')).toHaveValue(code)
}

const pick = (page: Page, code: string) =>
  page.getByTestId('language-select').selectOption(code)

for (const order of ['save first', 'download first'] as const)
  test(
    'A-8, A-4 a failed save and a failed download are both said, ' + order,
    async ({ page }) => {
      const errors = unhandled(page)
      const { account, answer } = await spanishArea(page)
      await pick(page, 'ta')
      await expect(page.getByTestId('language-saving')).toHaveText(
        strings('ta').parentArea.languageSaving,
      )
      const hi = await controlBundle(page, 'hi', 'hold')
      await pick(page, 'hi')
      await hi.requested()
      if (order === 'save first') {
        await answer(false)
        // the saved language returns although the newer choice is still on its way
        await expect(page.locator('html')).toHaveAttribute('lang', 'es')
        await expect(page.getByTestId('language-select')).toHaveValue('hi')
        await hi.drop()
      } else {
        await hi.drop()
        await expect(notice(page)).toBeVisible()
        await answer(false)
      }
      await expect(page.getByTestId('language-error')).toBeVisible()
      await settled(page)
      await expectArea(page, 'es')
      await expect(notice(page).locator('p')).toHaveText(
        failure('es', 'हिन्दी'),
      )
      await expect(page.getByTestId('language-error')).toHaveText(
        strings('es').parentArea.languageNotSaved,
      )
      await expect(page.getByTestId('language-saved')).toHaveCount(0)
      await expect(page.getByTestId('language-saving')).toHaveCount(0)
      expect(account.writes).toEqual(['ta'])
      expect(account.row.language).toBe('es')
      expect(await violations(page)).toEqual([])
      expect(errors).toEqual([])
    },
  )

test('A-8, A-4 a third choice that fails ends on the saved language with its notice', async ({
  page,
}) => {
  const { account, answer } = await spanishArea(page)
  await pick(page, 'ta')
  await expectArea(page, 'ta')
  const hi = await controlBundle(page, 'hi', 'hold')
  await pick(page, 'hi')
  await hi.requested()
  await answer(false)
  await controlBundle(page, 'ml', 'abort')
  await pick(page, 'ml')
  await expect(notice(page).locator('p')).toHaveText(failure('es', 'മലയാളം'))
  await hi.release()
  await settled(page)
  await expectArea(page, 'es')
  await expect(notice(page)).toBeVisible()
  await expect(page.getByTestId('language-saved')).toHaveCount(0)
  expect(account.writes).toEqual(['ta'])
})

test('A-8, A-4 a failed choice on a later visit still reports itself', async ({
  page,
}) => {
  const { account, answer } = await spanishArea(page)
  await pick(page, 'ta')
  await expectArea(page, 'ta')
  const hi = await controlBundle(page, 'hi', 'hold')
  await pick(page, 'hi')
  await hi.requested()
  await answer(false)
  await page.locator('header a[href="/"]').click()
  await expect(page).toHaveURL(/\/es$/)
  // A-7: the download ends while the child page may still be on its way; it must not take that page over
  await hi.release()
  await expect(page.getByTestId('ui-language')).toHaveValue('es')
  await settled(page)
  await expect(page).toHaveURL(/\/es$/)
  expect(account.writes).toEqual(['ta'])
  // same document, as a link inside the app would do it
  await page.evaluate(() => {
    history.pushState({}, '', '/parent')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expectArea(page, 'es')
  await controlBundle(page, 'ml', 'abort')
  await pick(page, 'ml')
  await expect(notice(page).locator('p')).toHaveText(failure('es', 'മലയാളം'))
  await settled(page)
  // still there: nothing has taken it away again
  await expect(notice(page)).toBeVisible()
  await expectArea(page, 'es')
  expect(account.writes).toEqual(['ta'])
})

test('L-2 Try again keeps keyboard focus, then moves it to the selector', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const ml = await controlBundle(page, 'ml', 'abort')
  await choose(page, 'ml')
  const retry = page.getByTestId('language-retry')
  await expect(retry).toBeVisible()
  // the retried download fetches the file: hold that
  ml.set('hold')
  await retry.focus()
  await page.keyboard.press('Enter')
  await expect(retry).toHaveAttribute('aria-disabled', 'true')
  await expect(retry).toBeFocused()
  await ml.drop()
  await expect(retry).toHaveAttribute('aria-disabled', 'false')
  await expect(retry).toBeFocused()
  await expect(notice(page).locator('p')).toHaveText(failure('en', 'മലയാളം'))
  ml.set('pass')
  await page.keyboard.press('Enter')
  await expectShown(page, 'ml')
  await expect(notice(page)).toHaveCount(0)
  await expect(page.getByTestId('ui-language')).toBeFocused()
})

for (const shown of ['en', 'ta', 'ar'] as const)
  test(
    'A-4 the failure notice passes an automated accessibility scan, in ' +
      shown,
    async ({ page }) => {
      await page.goto('/' + shown + '/parents')
      await expectShown(page, shown)
      await controlBundle(page, 'ml', 'abort')
      await choose(page, 'ml')
      await expect(notice(page)).toBeVisible()
      expect(await violations(page)).toEqual([])
    },
  )
