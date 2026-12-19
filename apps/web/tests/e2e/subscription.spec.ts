import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { frames, ready, sideways } from './a11y'
import { signIn } from './helpers'
import { strings } from './language'

// SUB-1..SUB-6: Wonder Plus, with TEST billing (VITE_BILLING=test in .env.e2e; no money, no provider).
// A premium item is shut for a child's device until a grown-up starts a (test) subscription; the child area never
// shows a price. The paywall is a UI-level one (D-081).
test.use({
  serviceWorkers: 'block',
  locale: 'en-US',
  viewport: { width: 1280, height: 800 },
})

const PREMIUM_STORY = 'the-ant-and-the-grasshopper'
const PREMIUM_SONG = 'row-row-row-your-boat'
const FREE_STORY = 'the-moon-and-the-little-fox'
const KEY = 'wonderiva.subscription'

const stored = (page: Page) =>
  page.evaluate((k) => window.localStorage.getItem(k), KEY)

async function openStory(page: Page, slug: string, code = 'en') {
  await page.goto(`/${code}/stories/${slug}`)
  await ready(page, code)
}

/** What the grown-up sees at /parent, after the (faked) sign-in. */
async function grownUp(page: Page) {
  await signIn(page)
  await expect(page.getByTestId('plus-panel')).toBeVisible()
}

test('a child with no subscription: premium items are marked, and shut without a price', async ({
  page,
}) => {
  await page.goto('/en/stories')
  await ready(page, 'en', page.getByTestId('content-card').first())
  const badges = page.getByTestId('plus-badge')
  await expect(badges.first()).toBeVisible()
  for (const b of await badges.all())
    await expect(b).toHaveAttribute('data-locked', 'true')
  // a free story carries no badge
  await expect(
    page.locator(
      `[data-testid="content-card"][href$="/${FREE_STORY}"] [data-testid="plus-badge"]`,
    ),
  ).toHaveCount(0)

  await openStory(page, PREMIUM_STORY)
  const shut = page.getByTestId('locked')
  await expect(shut).toBeVisible()
  await expect(shut).toContainText(/grown-up/i)
  await expect(shut).not.toContainText(/[$€£]|\d+\.\d\d/)
  await expect(page.getByTestId('story-reader')).toHaveCount(0)
  await expect(page.getByTestId('read-aloud')).toHaveCount(0)
  // no checkout, plan or price anywhere in the child area
  await expect(page.getByTestId('plus-panel')).toHaveCount(0)
  await expect(page.getByTestId('start-plus_monthly')).toHaveCount(0)
  expect(await stored(page)).toBeNull()
})

test('a free story opens as before', async ({ page }) => {
  await openStory(page, FREE_STORY)
  await expect(page.getByTestId('locked')).toHaveCount(0)
  await expect(page.getByTestId('story-reader')).toBeVisible()
})

test('a shut song has no player', async ({ page }) => {
  await page.goto(`/en/songs/${PREMIUM_SONG}`)
  await ready(page, 'en', page.getByTestId('locked'))
  await expect(page.getByTestId('song-player')).toHaveCount(0)
  await expect(page.getByTestId('song-play')).toHaveCount(0)
})

test('"Ask a grown-up" leads to the grown-ups page, which keeps its maths gate', async ({
  page,
}) => {
  await openStory(page, PREMIUM_STORY)
  await page.getByTestId('locked-grownups').click()
  await expect(page).toHaveURL(/\/en\/parents$/)
  await expect(page.getByTestId('parent-gate')).toBeVisible()
  await expect(page.getByTestId('parent-settings')).toHaveCount(0)
  await expect(page.getByTestId('manage-plus')).toHaveCount(0)
  await expect(page.getByTestId('plan-plus_monthly')).toHaveCount(0)
})

test('the gate opens a note for the grown-up that leads to their account', async ({
  page,
}) => {
  await page.goto('/en/parents')
  const q = await page.getByText(/What is \d+ \+ \d+\?/).textContent()
  const [, a, b] = q!.match(/(\d+) \+ (\d+)/)!
  await page.getByLabel('Your answer').fill(String(Number(a) + Number(b)))
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByTestId('manage-plus')).toHaveAttribute(
    'href',
    '/parent',
  )
})

test('the grown-up area: test banner, both plans, no subscription yet', async ({
  page,
}) => {
  await grownUp(page)
  await expect(page.getByTestId('test-billing')).toContainText(/test/i)
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'none',
  )
  await expect(page.getByTestId('plan-plus_monthly')).toContainText('$4.99')
  await expect(page.getByTestId('plan-plus_yearly')).toContainText('$39.99')
  await expect(page.getByTestId('plus-cancel')).toHaveCount(0)
})

test('starting a plan opens the premium items on the device, cancelling keeps them to the end, resuming and a reload keep them', async ({
  page,
}) => {
  await grownUp(page)
  await page.getByTestId('start-plus_monthly').click()
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'active',
  )
  await expect(page.getByTestId('plus-plan')).toBeVisible()
  await expect(page.getByTestId('plan-plus_yearly')).toHaveCount(0)
  const record = JSON.parse((await stored(page))!)
  expect(record).toMatchObject({
    plan: 'plus_monthly',
    status: 'active',
    provider: 'test',
    cancelAtPeriodEnd: false,
  })
  expect(Object.keys(record).sort()).toEqual([
    'cancelAtPeriodEnd',
    'currentPeriodEnd',
    'plan',
    'provider',
    'status',
  ])
  const end = Date.parse(record.currentPeriodEnd)
  expect(end).toBeGreaterThan(Date.now() + 27 * 864e5)
  expect(end).toBeLessThan(Date.now() + 32 * 864e5)

  // the child area, same device: the story opens, the badge is the open one
  await openStory(page, PREMIUM_STORY)
  await expect(page.getByTestId('locked')).toHaveCount(0)
  await expect(page.getByTestId('story-reader')).toBeVisible()
  await page.goto('/en/stories')
  await ready(page, 'en', page.getByTestId('content-card').first())
  for (const b of await page.getByTestId('plus-badge').all())
    await expect(b).toHaveAttribute('data-locked', 'false')

  // cancel: still open, with an end date
  await page.goto('/parent')
  await page.getByTestId('plus-cancel').click()
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'canceling',
  )
  await openStory(page, PREMIUM_STORY)
  await expect(page.getByTestId('story-reader')).toBeVisible()

  // resume, and the choice survives a reload
  await page.goto('/parent')
  await page.getByTestId('plus-resume').click()
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'active',
  )
  await page.reload()
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'active',
  )
})

test('the yearly plan lasts a year', async ({ page }) => {
  await grownUp(page)
  await page.getByTestId('start-plus_yearly').click()
  const record = JSON.parse((await stored(page))!)
  expect(Date.parse(record.currentPeriodEnd)).toBeGreaterThan(
    Date.now() + 360 * 864e5,
  )
  await openStory(page, PREMIUM_STORY)
  await expect(page.getByTestId('story-reader')).toBeVisible()
})

test('an ended subscription shuts the items again and offers the plans', async ({
  page,
}) => {
  await page.addInitScript(
    ([k]) =>
      window.localStorage.setItem(
        k!,
        JSON.stringify({
          plan: 'plus_monthly',
          status: 'active',
          currentPeriodEnd: '2020-01-01T00:00:00.000Z',
          cancelAtPeriodEnd: false,
          provider: 'test',
        }),
      ),
    [KEY],
  )
  await openStory(page, PREMIUM_STORY)
  await expect(page.getByTestId('locked')).toBeVisible()
  await grownUp(page)
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'expired',
  )
  await expect(page.getByTestId('plan-plus_monthly')).toBeVisible()
})

test('a damaged record is ignored: the items stay shut and nothing breaks', async ({
  page,
}) => {
  await page.addInitScript(
    ([k]) => window.localStorage.setItem(k!, '{"plan":"gold"'),
    [KEY],
  )
  await openStory(page, PREMIUM_STORY)
  await expect(page.getByTestId('locked')).toBeVisible()
})

test('two tabs of one device agree', async ({ page, context }) => {
  await grownUp(page)
  const child = await context.newPage()
  await openStory(child, PREMIUM_STORY)
  await expect(child.getByTestId('locked')).toBeVisible()
  await page.getByTestId('start-plus_monthly').click()
  await expect(child.getByTestId('story-reader')).toBeVisible()
  await page.getByTestId('plus-cancel').click()
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'canceling',
  )
  await child.close()
})

test('the plan buttons work with the keyboard alone', async ({ page }) => {
  await grownUp(page)
  const start = page.getByTestId('start-plus_yearly')
  await start.focus()
  await expect(start).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'active',
  )
  const cancel = page.getByTestId('plus-cancel')
  await cancel.focus()
  await page.keyboard.press('Space')
  await expect(page.getByTestId('plus-status')).toHaveAttribute(
    'data-state',
    'canceling',
  )
})

test('every button of the panel is at least 44 px', async ({ page }) => {
  await grownUp(page)
  for (const b of await page
    .getByTestId('plus-panel')
    .getByRole('button')
    .all()) {
    const box = (await b.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeGreaterThanOrEqual(44)
  }
})

test('the lock and the panel fit a phone, with nothing scrolling sideways', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await openStory(page, PREMIUM_STORY)
  await expect(page.getByTestId('locked')).toBeVisible()
  await frames(page)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  await page.goto('/en/stories')
  await ready(page, 'en', page.getByTestId('content-card').first())
  expect(await sideways(page)).toBeLessThanOrEqual(0)
  await grownUp(page)
  await frames(page)
  expect(await sideways(page)).toBeLessThanOrEqual(0)
})

for (const code of ['ar', 'ta', 'ja']) {
  test(`${code}: the lock speaks the language and the badge is on the cards`, async ({
    page,
  }) => {
    const text = strings(code) as unknown as {
      plus: { lockedTitle: string; badge: string }
    }
    await page.goto(`/${code}/stories`)
    await ready(page, code, page.getByTestId('content-card').first())
    if (code === 'ar')
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await expect(page.getByTestId('plus-badge').first()).toContainText(
      text.plus.badge,
    )
    await page.goto(`/${code}/stories/${PREMIUM_STORY}`)
    await ready(page, code)
    // the story may exist only in some languages: the lock shows for the item either way
    await expect(page.getByTestId('locked')).toContainText(
      text.plus.lockedTitle,
    )
    expect(await sideways(page)).toBeLessThanOrEqual(0)
  })
}

test('search lists a shut item with its badge', async ({ page }) => {
  await page.goto('/en/search?q=grasshopper')
  await ready(page, 'en', page.getByTestId('content-card').first())
  await expect(page.getByTestId('plus-badge').first()).toHaveAttribute(
    'data-locked',
    'true',
  )
})

const axeSummary = async (page: Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations.map(
    (v) =>
      `${v.id}: ${v.nodes
        .slice(0, 3)
        .map((n) => n.target.join(' '))
        .join(' | ')}`,
  )

for (const code of ['en', 'ar']) {
  test(`axe: the shut page and the cards, ${code}`, async ({ page }) => {
    await page.goto(`/${code}/stories`)
    await ready(page, code, page.getByTestId('plus-badge').first())
    expect(await axeSummary(page)).toEqual([])
    await page.goto(`/${code}/stories/${PREMIUM_STORY}`)
    await ready(page, code, page.getByTestId('locked'))
    expect(await axeSummary(page)).toEqual([])
  })
}

test('axe: the plan panel, before and after starting', async ({ page }) => {
  await grownUp(page)
  expect(await axeSummary(page)).toEqual([])
  await page.getByTestId('start-plus_monthly').click()
  await expect(page.getByTestId('plus-cancel')).toBeVisible()
  expect(await axeSummary(page)).toEqual([])
})
