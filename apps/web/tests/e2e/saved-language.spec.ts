import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { jwt, signIn } from './helpers'
import {
  accountRow,
  controlBundle,
  noSidewaysScroll,
  settled,
  strings,
  violations,
} from './language'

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

test('B-6 a signed-out visitor is asked about no account and gets the browser language', async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: 'ta-IN',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const account = await accountRow(page, chosen('fr'))
  const asked: string[] = []
  page.on('request', (r) => {
    if (/\/(auth|rest)\/v1\//.test(r.url())) asked.push(r.url())
  })
  // a copy left behind must be ignored and removed
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1')
      localStorage.setItem('wonderiva.uiLang', '"fr"')
    }
  })

  await page.goto('/parent')
  await expect(page.getByTestId('sign-in')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  expect(await copy(page)).toBeNull()

  await page.goto('/')
  await expect(page).toHaveURL(/\/ta$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  await expect(page.getByTestId('ui-language')).toHaveValue('ta')

  await page.goto('/parent/reset')
  await expect(page.getByTestId('reset-invalid')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')

  expect(asked).toEqual([])
  expect(account.reads()).toBe(0)
  expect(account.writes).toEqual([])
  await context.close()
})

test('B-7 the screen is usable while the account is read, and a choice made then wins', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('ta'))
  const answerRead = account.holdReads()
  await signIn(page)
  const select = page.getByTestId('language-select')
  await expect.poll(() => account.reads()).toBe(1)
  await expectArea(page, 'en')
  await expect(select).toBeEnabled()
  await expect(page.getByTestId('profile-item')).toBeVisible()

  await select.selectOption('fr')
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('fr').parentArea.languageSaved,
  )
  // the late answer still says Tamil
  const answered = page.waitForResponse('**/rest/v1/parents**')
  await answerRead()
  await (await answered).finished()
  await expectArea(page, 'fr')
  await page.locator('header a[href="/"]').click()
  await expect(page).toHaveURL(/\/fr$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  expect(await copy(page)).toBe('"fr"')
  expect(account.writes).toEqual(['fr'])
  expect(account.row.language).toBe('fr')
})

test('B-7 a late answer does not move the screen after a choice that failed', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('ta'))
  const answerRead = account.holdReads()
  await signIn(page)
  await expect.poll(() => account.reads()).toBe(1)
  await controlBundle(page, 'ml', 'abort')
  // watched only: a screen about to move to the late answer would have to download Tamil first
  const tamil = await controlBundle(page, 'ta', 'pass')
  await page.getByTestId('language-select').selectOption('ml')
  const notice = page.getByTestId('language-load-error')
  await expect(notice).toBeVisible()
  await answerRead()
  // the answer has been taken in: the device copy now holds it
  await expect.poll(() => copy(page)).toBe('"ta"')
  // whatever the page asked for in answer to it has been seen once a later request has
  await settled(page)
  await laterRequestSeen(page)
  expect(tamil.requests, 'the Tamil bundle was asked for').toEqual([])
  await expectArea(page, 'en')
  await expect(page).toHaveURL(/\/parent$/)
  await expect(notice).toBeVisible()
  expect(account.writes).toEqual([])
})

/**
 * Makes a request and waits until the test has seen it. A page's requests reach the test in the order made, so
 * every earlier one has been seen by then.
 */
async function laterRequestSeen(page: Page) {
  let seen = false
  await page.route('**/later-request', (route) => {
    seen = true
    return route.fulfill({ status: 204, body: '' })
  })
  await page.evaluate(() => fetch('/later-request').then(() => undefined))
  expect(seen).toBe(true)
}

/** A recovery link for the simulated grown-up, as recovery.spec builds it. */
async function recoveryLink(page: Page) {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = jwt({ sub: 'parent-1', exp })
  const passwords: string[] = []
  await page.route('**/auth/v1/**', (route) => {
    if (!route.request().url().includes('/user'))
      return route.fulfill({ status: 204, body: '' })
    if (route.request().method() === 'PUT')
      passwords.push(
        (route.request().postDataJSON() as { password: string }).password,
      )
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'parent-1',
        email: 'parent@example.com',
        aud: 'authenticated',
        role: 'authenticated',
        app_metadata: {},
        user_metadata: {},
        created_at: '2026-11-26T00:00:00.000Z',
      }),
    })
  })
  const url =
    '/parent/reset#access_token=' +
    token +
    '&expires_at=' +
    exp +
    '&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery'
  return { url, passwords }
}

for (const code of ['ta', 'ar'])
  test(
    'B-16 the recovery page uses the saved language and recovery works as before, in ' +
      code,
    async ({ page }) => {
      const text = JSON.parse(
        readFileSync('src/i18n/locales/' + code + '/common.json', 'utf8'),
      ) as { auth: Record<string, string> }
      const account = await accountRow(page, chosen(code))
      const link = await recoveryLink(page)
      await page.goto(link.url)
      await expect(page.getByTestId('new-password-input')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(page.locator('html')).toHaveAttribute(
        'dir',
        code === 'ar' ? 'rtl' : 'ltr',
      )
      await expect(
        page.getByTestId('reset-password').getByRole('heading', { level: 1 }),
      ).toHaveText(text.auth.resetTitle!)
      await expect(page).toHaveURL(/\/parent\/reset/)

      await page.getByTestId('new-password-input').fill('brand-new-password-1')
      await page.getByTestId('reset-submit').click()
      await expect(page.getByTestId('reset-done')).toHaveText(
        text.auth.passwordUpdated!,
      )
      expect(link.passwords).toEqual(['brand-new-password-1'])

      // ACC-3: the same signed-in grown-up, outside the recovery session, gets no form
      await page.reload()
      await expect(page.getByTestId('reset-invalid')).toHaveText(
        text.auth.resetInvalid!,
      )
      await expect(page.getByTestId('new-password-input')).toHaveCount(0)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      expect(account.writes).toEqual([])
    },
  )

// A-8, PD-6 (milestone §13.2, rules 2 and 4): when the saved language itself cannot be downloaded, the refused
// language stays on screen until the saved one can be shown. It is not presented as saved.
test('A-8 a refused save while the saved language cannot be downloaded: the choice stays, never as saved', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('es'))
  const answerRead = account.holdReads()
  await signIn(page)
  await expect.poll(() => account.reads()).toBe(1)
  const spanish = await controlBundle(page, 'es', 'abort')
  const answer = account.holdWrites()
  await page.getByTestId('language-select').selectOption('ta')
  await expect.poll(() => account.writes).toEqual(['ta'])
  await answerRead()
  await expect.poll(() => copy(page)).toBe('"es"')
  await answer(false)

  const refused = page.getByTestId('language-error')
  const notice = page.getByTestId('language-load-error')
  await expect(refused).toHaveText(strings('ta').parentArea.languageNotSaved)
  await expect(notice.locator('p')).toHaveText(
    strings('ta').common.languageFailed.replace('{{language}}', 'Español'),
  )
  await settled(page)
  await expectArea(page, 'ta')
  await expect(page.getByTestId('language-saved')).toHaveCount(0)
  await expect(page.getByTestId('language-saving')).toHaveCount(0)
  expect(account.row.language).toBe('es')

  spanish.set('pass')
  await page.getByTestId('language-retry').click()
  await expectArea(page, 'es')
  await expect(notice).toHaveCount(0)
  expect(account.writes).toEqual(['ta'])
})

// B-16 with a slow or failing read. The page shows no notice about the read: D7 places one in the grown-up
// area, and none is asserted or ruled out here.
for (const read of ['slow', 'failed'] as const)
  test(`B-16 the recovery page works while the saved language read is ${read}`, async ({
    page,
  }) => {
    const account = await accountRow(page, chosen('es'))
    if (read === 'failed') account.failReads(true)
    const answerRead = read === 'slow' ? account.holdReads() : null
    const link = await recoveryLink(page)
    await page.goto(link.url)
    const input = page.getByTestId('new-password-input')
    await expect(input).toBeVisible()
    await expect.poll(() => account.reads()).toBeGreaterThan(0)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await input.fill('brand-new-password-1')
    if (answerRead) {
      await answerRead()
      await expect(page.locator('html')).toHaveAttribute('lang', 'es')
      // what was typed, and where, is kept when the language changes
      await expect(input).toHaveValue('brand-new-password-1')
      await expect(input).toBeFocused()
    }
    await page.getByTestId('reset-submit').click()
    await expect(page.getByTestId('reset-done')).toHaveText(
      strings(read === 'slow' ? 'es' : 'en').auth.passwordUpdated,
    )
    expect(link.passwords).toEqual(['brand-new-password-1'])
    expect(account.writes).toEqual([])
  })

test('L-3 moving the start page to the saved language leaves focus where it is', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('ta'))
  await signIn(page)
  await expectArea(page, 'ta')
  await page.evaluate(() => localStorage.removeItem('wonderiva.uiLang'))
  const answerRead = account.holdReads()
  await page.goto('/')
  await expect(page).toHaveURL(/\/en$/)
  const link = page.locator('.wv-nav a').nth(1)
  await link.focus()
  await answerRead()
  await expect(page).toHaveURL(/\/ta$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  await expect(link).toBeFocused()
  // a navigation the reader asks for still takes focus to the content
  await page.keyboard.press('Enter')
  await expect(page).not.toHaveURL(/\/ta$/)
  await expect(page.locator('main#main')).toBeFocused()
})

test('B-8, L-2 a failed read passes an accessibility scan, and Retry keeps focus in reach', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('ta'))
  account.failReads(true)
  await signIn(page)
  const retry = page.getByTestId('language-read-retry')
  await expect(retry).toBeVisible()
  expect(await violations(page)).toEqual([])
  await retry.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('language-select')).toBeFocused()
  await expect(retry).toBeVisible()
})
