import { expect, test, type Page } from '@playwright/test'
import { signIn } from './helpers'
import { accountRow, expectShown, settled, strings } from './language'

// I18N-9 in real browsers: requests that never end (A-5), leaving the account area in the same instant as a
// download ends (A-7), and reading the account again while a save is outstanding (item 6). The account is
// simulated. The service worker is blocked so that requests can be controlled.
test.use({ serviceWorkers: 'block', locale: 'en-US' })

const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00.000001+00:00',
})
const unmarked = (language: string) => ({
  language,
  language_selected_at: null,
})

/** The imported chunk of one language is never answered; everything else, the retry file included, passes. */
async function neverAnswerImport(page: Page, code: string) {
  const marker = strings(code).nav.interfaceLanguage
  const escaped = [...marker]
    .map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
    .join('')
  /** The kind of each request for this bundle, in order. */
  const asked: string[] = []
  await page.route('**/assets/common-*', async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (
      !body.includes(marker) &&
      !body.toLowerCase().includes(escaped.toLowerCase())
    )
      return route.fallback()
    const kind = new URL(route.request().url()).pathname.split('.').pop()!
    asked.push(kind)
    if (kind !== 'js') return route.fulfill({ response, body })
    // neither fulfilled nor aborted
  })
  return asked
}

test('A-5 a download that never ends: choosing another language and then this one again shows it', async ({
  page,
}) => {
  const asked = await (async () => {
    await page.goto('/en/parents')
    return neverAnswerImport(page, 'ta')
  })()
  const select = page.getByTestId('ui-language')
  await select.selectOption('ta')
  await expect.poll(() => asked).toEqual(['js'])
  await expect(select).toHaveAttribute('aria-busy', 'true')
  await select.selectOption('en')
  await expectShown(page, 'en')
  await select.selectOption('ta')
  await expectShown(page, 'ta')
  await expect(select).toHaveAttribute('aria-busy', 'false')
  await expect(page).toHaveURL(/\/ta\/parents$/)
  // the second request is for the file: in Chromium and Firefox a second import would only have waited
  expect(asked).toEqual(['js', 'json'])
})

test('A-5 a download that never ends does not block the account area either', async ({
  page,
}) => {
  const account = await accountRow(page, unmarked('en'))
  await signIn(page)
  await expect.poll(() => account.reads()).toBeGreaterThan(0)
  const asked = await neverAnswerImport(page, 'ta')
  const select = page.getByTestId('language-select')
  await select.selectOption('ta')
  await expect.poll(() => asked).toEqual(['js'])
  await select.selectOption('en')
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('en').parentArea.languageSaved,
  )
  await select.selectOption('ta')
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('ta').parentArea.languageSaved,
  )
  await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
  expect(account.writes).toEqual(['en', 'ta'])
  expect(account.row.language).toBe('ta')
})

test('A-8 a save that is never answered holds nothing back, and cannot replace the later choice when it arrives', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('es'))
  await signIn(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'es')
  const answer = account.holdWrites()
  const select = page.getByTestId('language-select')
  await select.selectOption('ta')
  await expect.poll(() => account.writes).toEqual(['ta'])
  await select.selectOption('fr')
  // sent although the first is unanswered
  await expect.poll(() => account.writes).toEqual(['ta', 'fr'])
  await expect(page.getByTestId('language-saving')).toBeVisible()
  await answer(true, 1)
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('fr').parentArea.languageSaved,
  )
  // each write named the version it was replacing, exactly as the database had worded it
  expect(account.named).toEqual([
    'eq.2026-11-27T10:00:00.000001+00:00',
    'eq.2026-11-27T10:00:00.000001+00:00',
  ])
  const late = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && r.url().includes('/parents'),
  )
  await answer(true) // the first write reaches the database last
  await (await late).finished()
  await settled(page)
  expect(account.row.language).toBe('fr')
  await expect(page.getByTestId('language-saved')).toBeVisible()
  await expect(select).toHaveValue('fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  expect(account.writes).toEqual(['ta', 'fr'])
})

test('A-8 an earlier write that reaches the database first does not stop the later choice', async ({
  page,
}) => {
  const account = await accountRow(page, unmarked('en'))
  await signIn(page)
  await expect.poll(() => account.reads()).toBeGreaterThan(0)
  const answer = account.holdWrites()
  const select = page.getByTestId('language-select')
  await select.selectOption('ta')
  await expect.poll(() => account.writes).toEqual(['ta'])
  await select.selectOption('fr')
  await expect.poll(() => account.writes).toEqual(['ta', 'fr'])
  await answer(true) // stored first
  await answer(true) // names a version that has gone
  await expect.poll(() => account.writes).toEqual(['ta', 'fr', 'fr'])
  expect(account.named[0]).toBe('is.null')
  await expect(page.getByTestId('language-saved')).toHaveCount(0)
  await answer(true)
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('fr').parentArea.languageSaved,
  )
  expect(account.row.language).toBe('fr')
})

test('B-8 retrying the account read while a save is outstanding keeps the choice and says it is saving', async ({
  page,
}) => {
  const account = await accountRow(page, chosen('es'))
  account.failReads(true)
  await signIn(page)
  const retry = page.getByTestId('language-read-retry')
  await expect(retry).toBeVisible()
  account.failReads(false)
  const answer = account.holdWrites()
  await page.getByTestId('language-select').selectOption('ta')
  await expect.poll(() => account.writes).toEqual(['ta'])
  const answerRead = account.holdReads()
  await retry.click()
  const saving = page.getByTestId('language-saving')
  const stillSaving = async () => {
    await settled(page)
    await expect(page.locator('html')).toHaveAttribute('lang', 'ta')
    await expect(page.getByTestId('language-select')).toHaveValue('ta')
    await expect(saving).toHaveText(strings('ta').parentArea.languageSaving)
    await expect(page.getByTestId('language-saved')).toHaveCount(0)
  }
  await stillSaving()
  const read = page.waitForResponse((r) => r.url().includes('/parents'))
  await answerRead() // still Spanish: the save is not stored yet
  await (await read).finished()
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('wonderiva.uiLang')))
    .toBe('"es"')
  await stillSaving()
  await answer(true)
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('ta').parentArea.languageSaved,
  )
  await expect(saving).toHaveCount(0)
})

/**
 * Makes the download of a bundle end at a moment the test names, in the same task as something else: after a
 * failed import, "Try again" fetches the file, and that fetch is answered from inside the page.
 */
async function choosingTamilWithDownloadInHand(page: Page) {
  // Registered before the app's own listener, so that it hears of a Back first.
  await page.addInitScript(() => {
    addEventListener('popstate', () =>
      (window as unknown as { onBack?: () => void }).onBack?.(),
    )
  })
  const account = await accountRow(page, unmarked('en'))
  await signIn(page)
  await expect.poll(() => account.reads()).toBeGreaterThan(0)
  const marker = strings('ta').nav.interfaceLanguage
  await page.route('**/assets/common-*', async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    const escaped = [...marker]
      .map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
      .join('')
    if (
      body.includes(marker) ||
      body.toLowerCase().includes(escaped.toLowerCase())
    )
      return route.abort()
    return route.fallback()
  })
  await page.getByTestId('language-select').selectOption('ta')
  await expect(page.getByTestId('language-load-error')).toBeVisible()
  await page.evaluate((bundle) => {
    const real = window.fetch.bind(window)
    window.fetch = (input, init) => {
      if (!/\/assets\/common-[^/]*\.json$/.test(String(input)))
        return real(input, init)
      return new Promise((resolve) => {
        ;(window as unknown as { arrive: () => void }).arrive = () =>
          resolve({
            ok: true,
            status: 200,
            json: () => Promise.resolve(bundle),
          } as Response)
      })
    }
  }, strings('ta'))
  await page.getByTestId('language-retry').click()
  await expect.poll(() => page.evaluate(() => 'arrive' in window)).toBe(true)
  return account
}

for (const order of ['download first', 'navigation first'] as const)
  for (const way of ['the header link', 'the Back button'] as const)
    test(`A-7 leaving by ${way} in the same instant as the download ends, ${order}: nothing is shown or saved`, async ({
      page,
    }) => {
      // somewhere for Back to go: an English child page, then the account area
      await page.goto('/en/parents')
      const account = await choosingTamilWithDownloadInHand(page)
      if (way === 'the Back button')
        // two entries, so that one step back is a child page of the same app
        await page.evaluate(() => {
          history.replaceState({}, '', '/en/parents')
          history.pushState({}, '', '/parent')
        })
      const stillOnScreen = await page.evaluate(
        ([how, first]) =>
          new Promise<boolean>((done) => {
            const arrive = (window as unknown as { arrive: () => void }).arrive
            const area = () =>
              !!document.querySelector('[data-testid="parent-area"]')
            if (how === 'the header link') {
              const link = document.querySelector<HTMLAnchorElement>(
                '[data-testid="parent-area"] header a[href="/"]',
              )!
              if (first === 'download first') arrive()
              link.click()
              if (first === 'navigation first') arrive()
              done(area())
            } else {
              // Back takes effect in a task of its own, and React renders it before that task is over. The
              // download ends in the one gap there is: the address has changed and the app has not heard yet.
              ;(window as unknown as { onBack?: () => void }).onBack = () => {
                arrive()
                done(area())
              }
              history.back()
            }
          }),
        [way, order] as const,
      )
      expect(stillOnScreen, 'the account area had not been replaced yet').toBe(
        true,
      )
      await expect(page.getByTestId('parent-area')).toHaveCount(0)
      await expect(page).toHaveURL(
        way === 'the header link' ? /\/en$/ : /\/en\/parents$/,
      )
      await settled(page)
      await expectShown(page, 'en')
      await expect(page.getByTestId('language-load-error')).toHaveCount(0)
      expect(account.writes).toEqual([])
      expect(
        await page.evaluate(() => localStorage.getItem('wonderiva.uiLang')),
      ).toBeNull()
    })

test('A-7 control: the same download ending without leaving is shown and saved', async ({
  page,
}) => {
  const account = await choosingTamilWithDownloadInHand(page)
  await page.evaluate(() =>
    (window as unknown as { arrive: () => void }).arrive(),
  )
  await expect(page.getByTestId('language-saved')).toHaveText(
    strings('ta').parentArea.languageSaved,
  )
  expect(account.writes).toEqual(['ta'])
})
