import { expect, test, type Page } from '@playwright/test'
import { signIn } from './helpers'
import { accountRow, noSidewaysScroll, strings } from './language'

// ACC-10 in real browsers, against a simulated account. A second browser context stands for a second device.
// The service worker is blocked: in Playwright's WebKit a controlled page's account requests skip the
// simulation after a reload.
test.use({ locale: 'en-US', serviceWorkers: 'block' })

const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00.000Z',
})
const unmarked = (language: string) => ({
  language,
  language_selected_at: null,
})
const copy = (page: Page) =>
  page.evaluate(() => localStorage.getItem('wonderiva.uiLang'))

/** The grown-up area, wholly in one language. */
async function expectArea(page: Page, code: string) {
  await expect(page.locator('html')).toHaveAttribute('lang', code)
  await expect(page.locator('html')).toHaveAttribute(
    'dir',
    code === 'ar' ? 'rtl' : 'ltr',
  )
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    strings(code).parentArea.title,
  )
  await expect(page.getByTestId('language-select')).toHaveValue(code)
}

test('B-1 the saved language is shown after sign-in, reload, and on a second device', async ({
  page,
  browser,
}) => {
  const account = await accountRow(page, chosen('ta'))
  await signIn(page)
  await expectArea(page, 'ta')
  expect(await copy(page)).toBe('"ta"')
  const beforeReload = account.reads()
  await page.reload()
  await expect.poll(() => account.reads()).toBeGreaterThan(beforeReload)
  await expectArea(page, 'ta')
  await expect(page.getByTestId('language-read-error')).toHaveCount(0)

  const second = await browser.newContext({
    locale: 'en-US',
    serviceWorkers: 'block',
  })
  const other = await second.newPage()
  const there = await accountRow(other, account.row)
  await signIn(other)
  await expectArea(other, 'ta')
  expect([...account.writes, ...there.writes]).toEqual([])
  await second.close()
})

test('B-1 a new choice is there after a reload, right to left', async ({
  page,
}) => {
  const account = await accountRow(page, unmarked('en'))
  await signIn(page)
  await page.getByTestId('language-select').selectOption('ar')
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('ar').parentArea.languageSaved,
  )
  // Nothing on the device: only the account can supply the language.
  await page.evaluate(() => localStorage.removeItem('wonderiva.uiLang'))
  await page.reload()
  await expectArea(page, 'ar')
  expect(account.writes).toEqual(['ar'])
})

for (const [name, row, shown] of [
  ['B-4 chosen English wins over a Tamil browser', chosen('en'), 'en'],
  ['B-17 unrecorded English follows the browser', unmarked('en'), 'ta'],
] as const)
  test(name, async ({ browser }) => {
    const context = await browser.newContext({
      locale: 'ta-IN',
      serviceWorkers: 'block',
    })
    const page = await context.newPage()
    const account = await accountRow(page, { ...row })
    await signIn(page)
    await expect.poll(() => account.reads()).toBeGreaterThan(0)
    await expectArea(page, shown)
    expect(account.writes).toEqual([])
    await context.close()
  })

test('B-12 the start page and Back to child area use it; an address keeps its own', async ({
  page,
}) => {
  await accountRow(page, chosen('es'))
  await signIn(page)
  await expectArea(page, 'es')

  await page.locator('header a[href="/"]').click()
  await expect(page).toHaveURL(/\/es$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')

  await page.goto('/fr/parents')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByTestId('ui-language')).toHaveValue('fr')
  await expect(page).toHaveURL(/\/fr\/parents$/)

  await page.goto('/')
  await expect(page).toHaveURL(/\/es$/)
})

test('B-12 a device with nothing stored opens the start page in the saved language', async ({
  page,
}) => {
  await accountRow(page, chosen('ml'))
  await signIn(page)
  await expectArea(page, 'ml')
  await page.evaluate(() => localStorage.removeItem('wonderiva.uiLang'))
  await page.goto('/')
  await expect(page).toHaveURL(/\/ml$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ml')
})

test('B-8 a failed read is reported on a narrow screen, and Retry restores', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  const account = await accountRow(page, chosen('ta'))
  account.failReads(true)
  await signIn(page)
  const notice = page.getByTestId('language-read-error')
  await expect(notice.locator('p')).toHaveText(
    // browser language en-US is the fallback
    'Your saved language could not be loaded.',
  )
  await expectArea(page, 'en')
  expect(await noSidewaysScroll(page)).toBe(0)

  account.failReads(false)
  await page.getByTestId('language-read-retry').click()
  await expectArea(page, 'ta')
  await expect(notice).toHaveCount(0)
  expect(account.writes).toEqual([])
})

test('B-11 sign-out removes the device copy and keeps the screen', async ({
  page,
}) => {
  await accountRow(page, chosen('ta'))
  await signIn(page)
  await expectArea(page, 'ta')
  await page.getByTestId('sign-out').click()
  await expect(page.getByTestId('sign-in')).toBeVisible()
  expect(await copy(page)).toBeNull()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  await page.goto('/')
  await expect(page).toHaveURL(/\/en$/)
})
