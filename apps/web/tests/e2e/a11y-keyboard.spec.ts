import { expect, test, type Page } from '@playwright/test'
import { frames, ready, sideways, tabReachesLinks } from './a11y'
import { signIn } from './helpers'
import { accountRow, controlBundle, expectShown, strings } from './language'

// WCAG 3.2.2 for the header's interface language selector (finding A4-3), with the browser's own keyboard,
// mouse and touch events. Headless engines on one operating system: what the lists of other systems do is in
// docs/accessibility-testing.md.
test.use({
  serviceWorkers: 'block',
  locale: 'en-US',
  viewport: { width: 1280, height: 720 },
})

const select = (page: Page) => page.getByTestId('ui-language')
const apply = (page: Page) => page.getByTestId('ui-language-apply')

async function open(page: Page) {
  await page.goto('/en/parents')
  await ready(page, 'en', page.getByTestId('parent-gate'))
  await select(page).focus()
}

/** The page is the one that was opened, in its language, with the keyboard still on the selector. */
async function expectUndisturbed(page: Page, after: string) {
  await frames(page)
  expect(new URL(page.url()).pathname, after).toBe('/en/parents')
  await expect(page.locator('html'), after).toHaveAttribute('lang', 'en')
  await expect(select(page), after).toBeFocused()
}

/** The deliberate change: the address, the language, and focus moved to the new page (A11Y-1). */
async function expectChanged(page: Page, code: string) {
  await expect(page).toHaveURL(new RegExp(`/${code}/parents$`))
  await expectShown(page, code)
  await expect(page.locator('main')).toBeFocused()
  await expect(apply(page)).toHaveCount(0)
}

test('arrows, Home, End, Page keys and typing a name only move the selector', async ({
  page,
}) => {
  await open(page)
  const seen = new Set<string>()
  for (const key of [
    'ArrowDown',
    'ArrowDown',
    'ArrowUp',
    'ArrowRight',
    'ArrowLeft',
    'End',
    'Home',
    'PageDown',
    'PageUp',
    'f',
    'ArrowUp',
  ]) {
    await page.keyboard.press(key)
    await expectUndisturbed(page, key)
    const value = await select(page).inputValue()
    // offered exactly while the selector shows something other than the language in use
    await expect(apply(page), key).toHaveCount(value === 'en' ? 0 : 1)
    seen.add(value)
  }
  // the keys did move it, so the checks above had something to catch
  expect(seen.size).toBeGreaterThan(2)
})

for (const key of ['ArrowDown', 'End', 'f']) {
  test(`Enter applies the language moved to with ${key}`, async ({ page }) => {
    await open(page)
    await page.keyboard.press(key)
    const value = await select(page).inputValue()
    expect(value, `${key} moves the selector`).not.toBe('en')
    await expectUndisturbed(page, key)
    await page.keyboard.press('Enter')
    await expectChanged(page, value)
  })
}

test('Escape puts the language in use back', async ({ page }) => {
  await open(page)
  await page.keyboard.press('ArrowDown')
  await expect(apply(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(select(page)).toHaveValue('en')
  await expect(apply(page)).toHaveCount(0)
  await expectUndisturbed(page, 'Escape')
})

for (const key of ['Space', 'Enter']) {
  test(`Tab reaches the button, and ${key} on it applies`, async ({ page }) => {
    await open(page)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Tab')
    await expect(apply(page)).toBeFocused()
    await expect(select(page)).toHaveValue('ta')
    await expectStill(page)
    await page.keyboard.press(key)
    await expectChanged(page, 'ta')
  })
}

// WebKit sends no change event when a key moves back to the option it last reported, as after Escape: the
// selector must still offer to apply what it then shows.
test('after Escape, moving to the same language again offers it again', async ({
  page,
}) => {
  await open(page)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(select(page)).toHaveValue('en')
  await page.keyboard.press('ArrowDown')
  await expect(select(page)).toHaveValue('ta')
  await expect(apply(page)).toBeVisible()
  await expectStill(page)
  await page.keyboard.press('Enter')
  await expectChanged(page, 'ta')
})

async function expectStill(page: Page) {
  await frames(page)
  expect(new URL(page.url()).pathname).toBe('/en/parents')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
}

test('Tab and Shift+Tab leave the selector without changing anything', async ({
  page,
  browserName,
}) => {
  await open(page)
  // The selector sits between the logo and the header links. Where Tab skips links, it goes on to the page.
  // WebKit skips them in the Windows build and reaches them in the Linux one, which CI runs.
  const toLinks = tabReachesLinks(browserName) || process.platform === 'linux'
  const after = toLinks
    ? page.locator('.wv-nav a').first()
    : page.getByTestId('parent-gate').locator('input')
  /** Shift+Tab off the selector: to the logo, where Tab reaches links. */
  const expectLeftBackwards = async () => {
    await expect(select(page)).not.toBeFocused()
    if (toLinks) await expect(page.locator('.wv-logo')).toBeFocused()
  }
  // with nothing moved, the keys pass through as they would on any select
  await page.keyboard.press('Tab')
  await expect(after).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(select(page)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expectLeftBackwards()

  // backwards out of the selector: the moved-to language is dropped
  await select(page).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Shift+Tab')
  await expectLeftBackwards()
  await expect(select(page)).toHaveValue('en')
  await expect(apply(page)).toHaveCount(0)
  await expectStill(page)

  // forwards, past the button as well
  await select(page).focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Tab')
  await expect(apply(page)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(select(page)).toBeFocused()
  await expect(select(page)).toHaveValue('ta')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await expect(after).toBeFocused()
  await expect(apply(page)).toHaveCount(0)
  await expect(select(page)).toHaveValue('en')
  await expectStill(page)
})

test('the button applies with the mouse', async ({ page }) => {
  await open(page)
  await page.keyboard.press('ArrowDown')
  await apply(page).click()
  await expectChanged(page, 'ta')
})

test('keys that open the list change nothing by themselves', async ({
  page,
  browserName,
}) => {
  for (const key of ['Space', 'Alt+ArrowDown', 'Enter', 'F4']) {
    // NOT CHECKED on WebKit under Linux: there Alt+ArrowDown moves the selection and opens no list, and the page
    // cannot tell that from a pick out of an open list (docs/known-limitations.md). Checked on every other engine
    // and system, and Space, Enter and F4 are checked here too.
    if (
      key === 'Alt+ArrowDown' &&
      browserName === 'webkit' &&
      process.platform === 'linux'
    )
      continue
    await open(page)
    await page.keyboard.press(key)
    await expectUndisturbed(page, key)
    await expect(select(page)).toHaveValue('en')
  }
})

for (const key of ['Space', 'Alt+ArrowDown']) {
  test(`a pick from the list opened with ${key} applies at once`, async ({
    page,
    browserName,
  }) => {
    // Only headless Chromium has a list that the keyboard can drive on every system the suite runs on.
    test.skip(
      browserName !== 'chromium',
      'this engine shows no list here that a test can drive',
    )
    await open(page)
    await page.keyboard.press(key)
    await expect
      .poll(() => select(page).evaluate((el) => el.matches(':open')))
      .toBe(true)
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expectChanged(page, 'ta')
  })
}

test('a pick with the pointer applies at once', async ({ page }) => {
  await open(page)
  await select(page).click()
  await select(page).selectOption('ta')
  await expectChanged(page, 'ta')
})

test('a pick with the pointer applies at once after the keyboard has moved the selector', async ({
  page,
}) => {
  await open(page)
  await page.keyboard.press('ArrowDown')
  await select(page).selectOption('ar')
  await expectChanged(page, 'ar')
})

test('a value set without any key, as assistive technology does, applies at once', async ({
  page,
}) => {
  await open(page)
  await select(page).evaluate((el: HTMLSelectElement) => {
    el.value = 'ta'
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await expectChanged(page, 'ta')
})

test('touch: a pick applies at once, and the button can be tapped', async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    locale: 'en-US',
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  await page.goto('/en/parents')
  await ready(page, 'en', page.getByTestId('parent-gate'))
  await select(page).tap()
  await select(page).selectOption('ta')
  await expectShown(page, 'ta')
  await expect(page).toHaveURL(/\/ta\/parents$/)

  // a hardware keyboard on the same device
  await select(page).focus()
  await page.keyboard.press('ArrowDown')
  const next = await select(page).inputValue()
  await expect(page).toHaveURL(/\/ta\/parents$/)
  await apply(page).tap()
  await expect(page).toHaveURL(new RegExp(`/${next}/parents$`))
  await expectShown(page, next)
  await context.close()
})

test('a language whose download failed can be asked for again from the keyboard', async ({
  page,
}) => {
  await open(page)
  const tamil = await controlBundle(page, 'ta', 'abort')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('language-load-error')).toBeVisible()
  await expect(page).toHaveURL(/\/ta\/parents$/)
  await expect(select(page)).toHaveValue('en')

  tamil.set('pass')
  await select(page).focus()
  await page.keyboard.press('ArrowDown')
  // moving to it is still not asking for it
  await frames(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.keyboard.press('Enter')
  await expectShown(page, 'ta')
  await expect(page.getByTestId('language-load-error')).toHaveCount(0)
  await expect(select(page)).toBeFocused()
})

// PD-9: the account language selector holds a key's change in the same way, so arrows save nothing.
/** The account screen is wholly in the language: its own heading, not the child pages' navigation. */
async function expectAccountIn(page: Page, code: string) {
  await expect(page.locator('html')).toHaveAttribute('lang', code)
  await expect(page.locator('h1')).toHaveText(strings(code).parentArea.title)
}

async function openAccount(page: Page) {
  const account = await accountRow(page, {
    language: 'en',
    language_selected_at: null,
  })
  await signIn(page)
  await expect.poll(() => account.reads()).toBeGreaterThan(0)
  await ready(page, 'en', page.getByTestId('language-select'))
  await page.getByTestId('language-select').focus()
  return account
}

test('account selector: keys move it without saving; Enter, the button and Escape decide', async ({
  page,
}) => {
  const account = await openAccount(page)
  const choice = page.getByTestId('language-select')
  const confirm = page.getByTestId('language-apply')
  for (const key of ['ArrowDown', 'ArrowDown', 'End', 'Home', 'ArrowDown']) {
    await page.keyboard.press(key)
    await frames(page)
    await expect(page.locator('html'), key).toHaveAttribute('lang', 'en')
    await expect(choice, key).toBeFocused()
  }
  const first = await choice.inputValue()
  expect(first).not.toBe('en')
  await expect(confirm).toBeVisible()
  expect(account.writes).toEqual([])

  await page.keyboard.press('Enter')
  await expectAccountIn(page, first)
  await expect(page.getByTestId('language-saved')).toBeVisible()
  expect(account.writes).toEqual([first])
  await expect(choice).toBeFocused()
  await expect(confirm).toHaveCount(0)

  // Escape puts the language in use back, and the confirmation of the earlier save returns
  await page.keyboard.press('ArrowDown')
  await expect(confirm).toBeVisible()
  await expect(page.getByTestId('language-saved')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(choice).toHaveValue(first)
  await expect(confirm).toHaveCount(0)
  await expect(page.getByTestId('language-saved')).toBeVisible()

  // Tab reaches the button, which applies the choice and gives the keyboard back to the selector
  await page.keyboard.press('ArrowDown')
  const second = await choice.inputValue()
  expect(second).not.toBe(first)
  await page.keyboard.press('Tab')
  await expect(confirm).toBeFocused()
  await page.keyboard.press('Enter')
  await expectAccountIn(page, second)
  await expect(choice).toBeFocused()
  await expect.poll(() => account.writes).toEqual([first, second])
})

for (const code of ['ta', 'ml']) {
  test(`account selector: the confirm button fits a 320px window, held after ${code}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const account = await openAccount(page)
    const choice = page.getByTestId('language-select')
    await choice.selectOption(code)
    await expectAccountIn(page, code)
    await expect(page.getByTestId('language-saved')).toBeVisible()
    await choice.focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.getByTestId('language-apply')).toBeVisible()
    await frames(page)
    expect(await sideways(page)).toBe(0)
    expect(account.writes).toEqual([code])
  })
}
