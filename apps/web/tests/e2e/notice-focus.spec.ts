import { expect, test, type Page } from '@playwright/test'
import { jwt, signIn } from './helpers'
import { accountRow, controlBundle, settled, strings } from './language'

// WCAG 2.4.11 for the language failure notice (I18N-9 A-4), which stays at the bottom of the window: whatever
// the keyboard is on, forwards and backwards, the notice never lies over it. Geometry is sampled in the page.
//
// The page header must not lie over them either (finding A4-1): that is asserted at every stop too, and every
// stop has to be in the window.
test.use({ serviceWorkers: 'block' })

const VIEWPORTS = [
  { width: 320, height: 256 },
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
]
// The two longest scripts, and right to left. Tamil and Arabic run every state; Malayalam, to keep the suite's
// time down, the account area and a child page after a failed download.
const LOCALES = ['ta', 'ml', 'ar'] as const
type Locale = (typeof LOCALES)[number]
const BROWSER_LOCALE = { ta: 'ta-IN', ml: 'ml-IN', ar: 'ar' }
/** A second long language to be shown while its save is on the way. */
const OTHER: Record<Locale, string> = { ta: 'ml', ml: 'ta', ar: 'ml' }
const FAILING = 'hi'

const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00.000001+00:00',
})
const notice = (page: Page) => page.getByTestId('language-load-error')

/** Two frames twice over: whatever the page does in answer to a focus change has happened and been painted. */
async function painted(page: Page) {
  await settled(page)
  await settled(page)
}

interface Stop {
  id: number
  name: string
  inNotice: boolean
  /** Points of the focused element that are inside the window. */
  onScreen: number
  /** Of those, how many have the notice painted over the element. */
  covered: number
  /** For the notice's own buttons: nothing at all lies over the middle. */
  reachable: boolean
  /** The notice's first line is in the window with nothing over it. */
  noticeInSight: boolean
  /** The window is tall enough to show the whole element above the notice. */
  roomForBoth: boolean
  /** Of the points in the window, how many have the page header painted over the element. */
  underHeader: number
}

/**
 * The notice keeps its place at the bottom of the window, wherever the reader is on the page, with nothing over it
 * and clear of the page header.
 */
async function expectAtBottom(page: Page) {
  // the new page has finished fading in, which moves it as it goes
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  )
  // far enough down for the header to be wherever it is going to be
  await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }))
  await painted(page)
  const place = await page.evaluate(() => {
    const alert = document.querySelector('[data-testid="language-load-error"]')!
    const box = alert.getBoundingClientRect()
    const head = document.querySelector('.wv-header')!.getBoundingClientRect()
    let overlaid = 0
    for (let y = box.top + 2; y < Math.min(box.bottom, innerHeight); y += 8)
      for (let x = box.left + 4; x < box.right; x += 24)
        if (!alert.contains(document.elementFromPoint(x, y))) overlaid++
    return {
      fromBottom: innerHeight - box.bottom,
      share: box.height / innerHeight,
      belowHeader: box.top - head.bottom,
      overlaid,
    }
  })
  expect(
    Math.abs(place.fromBottom),
    'gap under the notice',
  ).toBeLessThanOrEqual(1)
  expect(place.share, 'window under the notice').toBeLessThanOrEqual(0.46)
  expect(place.belowHeader, 'notice below the header').toBeGreaterThanOrEqual(0)
  expect(place.overlaid, 'points of the notice with something over').toBe(0)
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await painted(page)
}

/** What is focused now, and whether the notice lies over it. */
function inspect(page: Page): Promise<Stop | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    if (!el || el === document.body || el === document.documentElement)
      return null
    const seen = ((
      window as unknown as { walk?: Map<Element, number> }
    ).walk ??= new Map())
    if (!seen.has(el)) seen.set(el, seen.size + 1)
    const alert = document.querySelector('[data-testid="language-load-error"]')
    const inNotice = !!alert?.contains(el)
    const box = el.getBoundingClientRect()
    const steps = 8
    let onScreen = 0
    let covered = 0
    let underHeader = 0
    const header = document.querySelector('.wv-header')
    for (let i = 0; i <= steps; i++)
      for (let j = 0; j <= steps; j++) {
        const x = box.left + 1 + (Math.max(box.width - 2, 0) * i) / steps
        const y = box.top + 1 + (Math.max(box.height - 2, 0) * j) / steps
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
        onScreen++
        if (header && !header.contains(el)) {
          // topmost first; a point outside the element's rounded corners is not the element's
          const here = document.elementsFromPoint(x, y)
          const head = here.findIndex((e) => header.contains(e))
          if (head !== -1 && here.findIndex((e) => el.contains(e)) > head)
            underHeader++
        }
        if (!alert || inNotice) continue
        // topmost first: is any part of the notice painted above the element here?
        const stack = document.elementsFromPoint(x, y)
        const over = stack.findIndex((e) => alert.contains(e))
        const own = stack.findIndex((e) => el.contains(e) && !alert.contains(e))
        if (over !== -1 && (own === -1 || over < own)) covered++
      }
    const middle = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + box.height / 2,
    )
    const line = alert?.querySelector('p')?.getBoundingClientRect()
    const noticeInSight =
      !!line &&
      !!alert?.contains(
        document.elementFromPoint(
          line.left + line.width / 2,
          line.top + Math.min(line.height / 2, 8),
        ),
      )
    return {
      id: seen.get(el)!,
      name:
        el.getAttribute('data-testid') ??
        `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 24)}`,
      inNotice,
      onScreen,
      covered,
      reachable: !!middle && el.contains(middle),
      noticeInSight,
      roomForBoth:
        box.height + (alert?.getBoundingClientRect().height ?? 0) + 16 <=
        innerHeight,
      underHeader,
    }
  })
}

/**
 * NOT keyboard navigation. The WebKit build the suite runs stops on form controls and buttons only: neither Tab
 * nor Option+Tab reaches a link. So that links are still judged there, each is given focus from a script, in the
 * walk's direction, and only where it then is gets checked. Nothing here shows that a keyboard can reach it.
 */
async function scriptedLinks(page: Page, backwards: boolean) {
  const count = await page.evaluate((reversed) => {
    ;(window as unknown as { walk?: unknown }).walk = undefined
    const links = [...document.querySelectorAll<HTMLElement>('a[href]')].filter(
      (el) => el.checkVisibility({ visibilityProperty: true }),
    )
    if (reversed) links.reverse()
    ;(window as unknown as { links: HTMLElement[] }).links = links
    return links.length
  }, backwards)
  expect(count, 'links to judge').toBeGreaterThan(0)
  const wrong: string[] = []
  for (let i = 0; i < count; i++) {
    await page.evaluate(
      (at) =>
        (window as unknown as { links: HTMLElement[] }).links[at]!.focus(),
      i,
    )
    await painted(page)
    const stop = await inspect(page)
    if (!stop) {
      wrong.push(`focus by script, link ${i}: did not take focus`)
      continue
    }
    const where = `focus by script, ${stop.name}`
    if (!stop.onScreen) wrong.push(`${where}: not in the window`)
    if (stop.underHeader)
      wrong.push(
        `${where}: header over ${stop.underHeader} of ${stop.onScreen} points`,
      )
    if (stop.covered)
      wrong.push(
        `${where}: notice over ${stop.covered} of ${stop.onScreen} points`,
      )
  }
  return wrong
}

/**
 * Tabs through the whole page one way, checking every stop. Returns the names visited.
 * In WebKit, Tab (with or without Option) does not stop on links: `scriptedLinks` covers their placement.
 */
async function walk(page: Page, browserName: string, backwards: boolean) {
  const key = [
    backwards ? 'Shift' : '',
    browserName === 'webkit' ? 'Alt' : '',
    'Tab',
  ]
    .filter(Boolean)
    .join('+')
  // Start from a known place, whatever had focus last: just before the page, or just after it.
  await page.evaluate((fromEnd) => {
    ;(window as unknown as { walk?: unknown }).walk = undefined
    document.querySelector('[data-walk-start]')?.remove()
    const start = document.createElement('span')
    start.tabIndex = -1
    start.dataset.walkStart = ''
    if (fromEnd) document.body.append(start)
    else document.body.prepend(start)
    start.focus()
  }, backwards)
  const visited = new Set<number>()
  const names: string[] = []
  const wrong: string[] = []
  const size = page.viewportSize()!
  let ended = false
  for (let press = 0; press < 250 && !ended; press++) {
    await page.keyboard.press(key)
    await painted(page)
    const stop = await inspect(page)
    // out of the page, or round to the start again
    ended = visited.size > 0 && (!stop || visited.has(stop.id))
    if (!stop || ended) continue
    visited.add(stop.id)
    names.push(stop.name)
    const where = `${key} to ${stop.name}`
    if (!stop.onScreen) wrong.push(`${where}: not in the window`)
    if (stop.underHeader)
      wrong.push(
        `${where}: header over ${stop.underHeader} of ${stop.onScreen} points`,
      )
    if (stop.covered)
      wrong.push(
        `${where}: notice over ${stop.covered} of ${stop.onScreen} points`,
      )
    if (stop.inNotice && !stop.reachable)
      wrong.push(`${where}: the notice's button is not reachable`)
    // In a window of ordinary height the notice also stays in sight. It may step aside in a very short one, or
    // for something too tall to be shown above it.
    if (size.height >= 500 && stop.roomForBoth && !stop.noticeInSight)
      wrong.push(`${where}: the notice is out of sight`)
  }
  expect(ended, 'the walk reached the end of the page').toBe(true)
  // the sign-in and reset screens have no links of their own
  if (browserName === 'webkit' && (await page.locator('a[href]').count()))
    wrong.push(...(await scriptedLinks(page, backwards)))
  expect(wrong, wrong.join('\n')).toEqual([])
  return names
}

/** Forwards and backwards; both reach every control listed. */
async function bothWays(page: Page, browserName: string, required: string[]) {
  for (const backwards of [false, true]) {
    const names = await walk(page, browserName, backwards)
    expect(names).toEqual(expect.arrayContaining(required))
  }
}

const ACTIONS = ['language-retry', 'language-reload']
const ACCOUNT = [
  ...ACTIONS,
  'language-select',
  'nickname-input',
  'change-current-input',
  'change-new-input',
  'change-password-submit',
  'delete-account-input',
  'delete-account',
  'cancel-account-delete',
]

async function openAccount(page: Page, locale: Locale) {
  await signIn(page)
  await expect(page.locator('html')).toHaveAttribute('lang', locale)
  await expect(page.getByTestId('profile-item')).toBeVisible()
  // enables the delete button, so that it is one of the stops
  await page.getByTestId('delete-account-input').fill('DELETE')
}

async function failChoice(page: Page) {
  await controlBundle(page, FAILING, 'abort')
  await page.getByTestId('language-select').selectOption(FAILING)
  await expect(notice(page)).toBeVisible()
}

for (const viewport of VIEWPORTS)
  for (const locale of LOCALES) {
    const at = `${locale} @ ${viewport.width}x${viewport.height}`
    test.describe(at, () => {
      test.use({ viewport, locale: BROWSER_LOCALE[locale] })

      test(`account area, after a failed download: ${at}`, async ({
        page,
        browserName,
      }) => {
        await accountRow(page, chosen(locale))
        await openAccount(page, locale)
        await failChoice(page)
        await bothWays(page, browserName, ACCOUNT)
      })

      if (locale !== 'ml')
        test(`account area, failed download while saving and after "not saved": ${at}`, async ({
          page,
          browserName,
        }) => {
          const account = await accountRow(page, chosen(locale))
          await openAccount(page, locale)
          const answer = account.holdWrites()
          await page.getByTestId('language-select').selectOption(OTHER[locale])
          await expect(page.getByTestId('language-saving')).toBeVisible()
          await failChoice(page)
          await expect(page.getByTestId('language-saving')).toBeVisible()
          await bothWays(page, browserName, ACCOUNT)

          await answer(false)
          await expect(page.getByTestId('language-error')).toBeVisible()
          await expect(page.locator('html')).toHaveAttribute('lang', locale)
          await expect(notice(page)).toBeVisible()
          await bothWays(page, browserName, ACCOUNT)
        })

      if (locale !== 'ml')
        test(`account area, failed download and failed account read: ${at}`, async ({
          page,
          browserName,
        }) => {
          const account = await accountRow(page, chosen(locale))
          account.failReads(true)
          await openAccount(page, locale)
          await expect(page.getByTestId('language-read-error')).toBeVisible()
          await failChoice(page)
          await bothWays(page, browserName, [...ACCOUNT, 'language-read-retry'])
        })

      if (locale !== 'ml')
        test(`a notice that appears over the focused control moves it clear: ${at}`, async ({
          page,
          browserName,
        }) => {
          await accountRow(page, chosen(locale))
          await openAccount(page, locale)
          const failing = await controlBundle(page, FAILING, 'hold')
          await page.getByTestId('language-select').selectOption(FAILING)
          await failing.requested()
          // Reached by keyboard, then placed against the bottom of the window, where the notice will appear.
          await page.getByTestId('change-current-input').focus()
          await page.keyboard.press(
            browserName === 'webkit' ? 'Alt+Tab' : 'Tab',
          )
          const input = page.getByTestId('change-new-input')
          await expect(input).toBeFocused()
          await input.evaluate((el) => el.scrollIntoView({ block: 'end' }))
          await painted(page)
          await failing.drop()
          await expect(notice(page)).toBeAttached()
          await painted(page)
          await expect(input).toBeFocused()
          const stop = (await inspect(page))!
          expect(stop.onScreen).toBeGreaterThan(0)
          expect(stop.covered, 'points under the notice').toBe(0)
          if (viewport.height >= 500) expect(stop.noticeInSight).toBe(true)
        })

      test(`a child page after a failed download: ${at}`, async ({
        page,
        browserName,
      }) => {
        await page.goto(`/${locale}/stories`)
        await expect(page.getByTestId('content-card').first()).toBeVisible()
        await controlBundle(page, FAILING, 'abort')
        await page.getByTestId('ui-language').selectOption(FAILING)
        await expect(notice(page)).toBeVisible()
        await expect(page.getByTestId('content-card').first()).toBeVisible()
        await expectAtBottom(page)
        await bothWays(page, browserName, [...ACTIONS, 'ui-language'])
      })

      if (locale !== 'ml')
        test(`the sign-in screen after a failed download: ${at}`, async ({
          browser,
          browserName,
        }) => {
          // The browser asks for a language that cannot be loaded; the words on screen are the long ones.
          const context = await browser.newContext({
            viewport,
            locale: 'hi-IN',
            serviceWorkers: 'block',
          })
          const page = await context.newPage()
          await page.goto(`/${locale}/parents`)
          await expect(page.locator('html')).toHaveAttribute('lang', locale)
          await controlBundle(page, FAILING, 'abort')
          await page.evaluate(() => {
            history.pushState({}, '', '/parent')
            dispatchEvent(new PopStateEvent('popstate', { state: {} }))
          })
          await expect(page.getByTestId('sign-in')).toBeVisible()
          await expect(notice(page)).toBeVisible()
          await bothWays(page, browserName, [
            ...ACTIONS,
            'email-input',
            'password-input',
            'auth-submit',
            'auth-switch',
            'auth-forgot',
          ])
          await context.close()
        })

      if (locale !== 'ml')
        test(`the password reset page after a failed download: ${at}`, async ({
          page,
          browserName,
        }) => {
          const account = await accountRow(page, chosen(FAILING))
          const answerRead = account.holdReads()
          await controlBundle(page, FAILING, 'abort')
          await page.route('**/auth/v1/**', (route) =>
            route.fulfill({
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
            }),
          )
          const exp = Math.floor(Date.now() / 1000) + 3600
          await page.goto(
            '/parent/reset#access_token=' +
              jwt({ sub: 'parent-1', exp }) +
              `&expires_at=${exp}&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery`,
          )
          await expect(page.getByTestId('new-password-input')).toBeVisible()
          // the long language is on screen before the account names one that cannot be loaded
          await expect(page.locator('html')).toHaveAttribute('lang', locale)
          await answerRead()
          await expect(notice(page)).toBeVisible()
          await expect(
            page
              .getByTestId('reset-password')
              .getByRole('heading', { level: 1 }),
          ).toHaveText(strings(locale).auth.resetTitle)
          await bothWays(page, browserName, [
            ...ACTIONS,
            'new-password-input',
            'reset-submit',
          ])
        })
    })
  }
