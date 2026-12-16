import { expect, test, type Page } from '@playwright/test'
import { frames, ready, sideways, tabReachesLinks } from './a11y'

// WCAG 1.4.10 (reflow), 1.4.4 (text size) and right-to-left layout of the page header and the pages under it
// (finding A4-1). A window of 320 by 256 CSS pixels is what a 1280 by 1024 window shows at 400% zoom.
test.use({ serviceWorkers: 'block' })

const VIEWPORTS = [
  // `stays`: whether the header is expected to stay at the top; undefined where it depends on the language
  { width: 320, height: 256, stays: false },
  { width: 320, height: 568, stays: false },
  { width: 390, height: 844, stays: undefined },
  { width: 1280, height: 720, stays: true },
]
const LOCALES = ['en', 'ta', 'ml', 'ar'] as const
const HEADER_CONTROLS = '.wv-logo, .wv-nav a, .wv-header select'

/** What the header takes of the window, wherever the page has been scrolled to. */
function header(page: Page) {
  return page.evaluate(() => {
    const el = document.querySelector('.wv-header')!
    const box = el.getBoundingClientRect()
    let covered = 0
    let points = 0
    for (let y = 4; y < innerHeight; y += 8)
      for (let x = 8; x < innerWidth; x += 24) {
        points++
        if (el.contains(document.elementFromPoint(x, y))) covered++
      }
    return {
      height: el.getBoundingClientRect().height,
      // what the browser does with it, however that was decided
      stays: getComputedStyle(el).position === 'sticky',
      top: box.top,
      bottom: box.bottom,
      share: covered / points,
    }
  })
}

/** Every header control can be brought wholly into the window with nothing over its middle. */
async function expectNavigationReachable(page: Page) {
  const controls = page.locator(HEADER_CONTROLS)
  expect(await controls.count()).toBe(11)
  const unreachable = await controls.evaluateAll((elements) =>
    elements
      .filter((el) => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' })
        const box = el.getBoundingClientRect()
        const inside =
          box.left >= -0.5 &&
          box.right <= document.documentElement.clientWidth + 0.5 &&
          box.top >= -0.5 &&
          box.bottom <= innerHeight + 0.5
        const middle = document.elementFromPoint(
          box.left + box.width / 2,
          box.top + box.height / 2,
        )
        return !inside || !el.contains(middle)
      })
      .map((el) => el.textContent?.trim().slice(0, 24)),
  )
  expect(unreachable, 'header controls that cannot be reached').toEqual([])
}

/** Nothing scrolls sideways, the header leaves the page room, and a reader far down the page sees the page. */
async function expectReflow(page: Page, where: string) {
  expect(await sideways(page), `${where}: sideways scroll`).toBeLessThanOrEqual(
    0,
  )
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await frames(page)
  const size = page.viewportSize()!
  const atTop = await header(page)
  expect(atTop.stays, `${where}: a header that stays`).toBe(
    atTop.height <= size.height / 3,
  )
  await page.evaluate(() =>
    scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: 'instant',
    }),
  )
  await frames(page)
  const down = await header(page)
  // The invariant of the fix: wherever the reader is, at least two thirds of the window are not the header.
  expect(down.share, `${where}: window under the header`).toBeLessThanOrEqual(
    0.34,
  )
  if (down.stays) expect(down.top, `${where}: the header stays`).toBe(0)
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await frames(page)
}

/** Follows a header link as a reader does, without loading the app again. */
async function follow(page: Page, locale: string, path: string) {
  await page.locator(`.wv-nav a[href="/${locale}${path}"]`).click()
  await expect(page).toHaveURL(new RegExp(`/${locale}${path}$`))
  await frames(page)
}

/** The page the reader asked for is in view after the link, not hidden behind or below the header. */
async function expectContentInView(page: Page, where: string) {
  await expect(page.locator('main')).toBeFocused()
  await frames(page)
  const seen = await page.evaluate(() => {
    const main = document.querySelector('main')!.getBoundingClientRect()
    const header = document.querySelector('.wv-header')!
    return {
      height:
        Math.min(main.bottom, innerHeight) -
        Math.max(main.top, header.getBoundingClientRect().bottom, 0),
      stays: getComputedStyle(header).position === 'sticky',
      start: main.top,
    }
  })
  expect(seen.height, `${where}: height of the page in view`).toBeGreaterThan(
    page.viewportSize()!.height / 3,
  )
  // Under a header that scrolls away, the reader is not left part-way down the new page. (A page still loading may
  // be too short to be scrolled right up to its beginning; its fade-in also shifts it a little.)
  if (!seen.stays)
    expect(seen.start, `${where}: start of the page`).toBeGreaterThanOrEqual(
      -10,
    )
}

for (const { width, height, stays } of VIEWPORTS)
  for (const locale of LOCALES) {
    const at = `${locale} @ ${width}x${height}`
    test(`the header leaves the page and its navigation usable: ${at}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height })
      await page.goto(`/${locale}`)
      const cards = page.getByTestId('content-card')
      await ready(page, locale, cards.first())
      await expectReflow(page, 'home')
      if (stays !== undefined) expect((await header(page)).stays).toBe(stays)
      await expectNavigationReachable(page)
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))

      // a child page, a game and the page for grown-ups
      await follow(page, locale, '/games')
      await expect(cards.first()).toBeVisible()
      await expectContentInView(page, 'games')
      await page.locator('a[href$="/games/animal-memory-match"]').click()
      await expect(page.getByTestId('game-view')).toBeVisible()
      await frames(page)
      await expectReflow(page, 'game')
      await follow(page, locale, '/stories')
      await expect(cards.first()).toBeVisible()
      await expectContentInView(page, 'stories')
      await expectReflow(page, 'stories')
      await follow(page, locale, '/parents')
      await expect(page.getByTestId('parent-gate')).toBeVisible()
      await expectContentInView(page, 'parents')
      await expectReflow(page, 'parents')
      await expectNavigationReachable(page)
    })
  }

// Text enlarged without zooming the layout: the header grows and has to stop staying.
for (const { width, height } of [
  { width: 390, height: 844 },
  { width: 1280, height: 720 },
])
  for (const locale of LOCALES) {
    const at = `${locale} @ ${width}x${height}`
    test(`text at twice its size: ${at}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      await page.goto(`/${locale}`)
      await ready(page, locale, page.getByTestId('content-card').first())
      const before = (await header(page)).height
      await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
      await expect
        .poll(async () => (await header(page)).height)
        .toBeGreaterThan(before)
      await frames(page)
      await expectReflow(page, 'home')
      await expectNavigationReachable(page)
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
      await follow(page, locale, '/games')
      await expect(page.getByTestId('content-card').first()).toBeVisible()
      await expectReflow(page, 'games')
      await follow(page, locale, '/search')
      await expect(page.getByTestId('search-input')).toBeVisible()
      await expectReflow(page, 'search')
      await follow(page, locale, '/parents')
      await expect(page.getByTestId('parent-gate')).toBeVisible()
      await expectReflow(page, 'parents')
    })
  }

// The header answers to the window as it changes: turning a device, zooming, or resizing.
test('the header stops and starts staying as the window changes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/ta/stories')
  await ready(page, 'ta', page.getByTestId('content-card').first())
  const staying = () =>
    page.evaluate(() => ({
      stays:
        getComputedStyle(document.querySelector('.wv-header')!).position ===
        'sticky',
      padding: document.documentElement.style.scrollPaddingTop,
    }))
  await expect.poll(async () => (await staying()).stays).toBe(true)
  expect(parseFloat((await staying()).padding)).toBeGreaterThan(100)
  await page.setViewportSize({ width: 320, height: 256 })
  await expect.poll(staying).toEqual({ stays: false, padding: '' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await expect.poll(async () => (await staying()).stays).toBe(true)
})

// Reserving room above what is focused must not move a reader whose focus goes into the header itself.
test('focus entering a header that stays leaves the reader where they were', async ({
  page,
}) => {
  // The reader is 600px down the page, so the page has to be taller than the window by more than that: the
  // stories list is about 1,240px tall since the 2026-12-16 redesign, which a 720px window left only 520px to scroll.
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto('/en/stories')
  await ready(page, 'en', page.getByTestId('content-card').first())
  const place = () => page.evaluate(() => Math.round(scrollY))
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - innerHeight,
      undefined,
    ),
    'the page can be scrolled the 600px that the test needs',
  ).toBeGreaterThanOrEqual(600)
  const readOn = async () => {
    await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }))
    await frames(page)
    expect(await place()).toBe(600)
  }
  const select = page.getByTestId('ui-language')
  // backwards into the header from the first control under it, and on within it
  await page
    .getByTestId('filter-content-language')
    .evaluate((el) => el.focus({ preventScroll: true }))
  // The page answers a change of focus in the next frame (it scrolls clear of the header what ends up under it).
  // Scrolling before that frame has run would be undone by it: it is not the reader's scrolling that is under test.
  await frames(page)
  await readOn()
  // the last header link, or the selector before them where Tab skips links
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('.wv-header :focus')).toHaveCount(1)
  await frames(page)
  expect(await place(), 'Shift+Tab into the header').toBe(600)
  // on within the header, to the selector
  await page
    .locator('.wv-nav a')
    .first()
    .evaluate((el) => el.focus())
  await page.keyboard.press('Shift+Tab')
  await expect(select).toBeFocused()
  await frames(page)
  expect(await place(), 'Shift+Tab to the selector').toBe(600)
  // by script, as when the failure notice hands focus back to the selector
  await select.evaluate((el) => el.blur())
  await readOn()
  await select.evaluate((el) => el.focus())
  await frames(page)
  expect(await place(), 'focus given to the selector').toBe(600)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('ui-language-apply')).toBeFocused()
  await frames(page)
  expect(await place(), 'Tab to the button').toBe(600)
})

// I18N-3: right to left, the header and the skip link mirror.
for (const { width, height } of VIEWPORTS) {
  test(`right to left, the header is mirrored and stays inside the window @ ${width}x${height}`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/ar')
    await ready(page, 'ar', page.getByTestId('content-card').first())
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const layout = await page.evaluate(() => {
      const box = (selector: string) =>
        document.querySelector(selector)!.getBoundingClientRect()
      const all = [
        ...document.querySelectorAll(
          '.wv-logo, .wv-nav a, .wv-header select, .wv-header label',
        ),
      ].map((el) => el.getBoundingClientRect())
      const logo = box('.wv-logo')
      const [first, second] = [...document.querySelectorAll('.wv-nav a')].map(
        (el) => el.getBoundingClientRect(),
      )
      const label = box('.wv-header label')
      const select = box('.wv-header select')
      return {
        width: document.documentElement.clientWidth,
        outside: all.filter(
          (b) =>
            b.left < -0.5 ||
            b.right > document.documentElement.clientWidth + 0.5,
        ).length,
        logoMiddle: logo.left + logo.width / 2,
        navRunsLeftward:
          second!.top > first!.top || second!.right <= first!.left + 0.5,
        labelBeforeSelect:
          label.top >= select.bottom - 0.5 ||
          label.bottom <= select.top + 0.5 ||
          label.left >= select.right - 0.5,
      }
    })
    expect(layout.outside, 'header controls outside the window').toBe(0)
    expect(layout.logoMiddle).toBeGreaterThan(layout.width / 2)
    expect(layout.navRunsLeftward).toBe(true)
    expect(layout.labelBeforeSelect).toBe(true)
    expect(await sideways(page)).toBeLessThanOrEqual(0)
    // the skip link appears at the start of the line, on the right
    const skip = page.locator('.wv-skip')
    if (tabReachesLinks(browserName)) await page.keyboard.press('Tab')
    // NOT keyboard navigation: Tab does not reach links in this engine, so only the placement is checked
    else await skip.focus()
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport({ ratio: 1 })
    const box = (await skip.boundingBox())!
    expect(box.x + box.width / 2).toBeGreaterThan(layout.width / 2)
  })
}
