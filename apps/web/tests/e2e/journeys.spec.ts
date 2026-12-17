import { expect, test, type Page } from '@playwright/test'

/**
 * End-to-end journeys against the production build running the real migrations + seed in
 * in-browser Postgres (VITE_DATA_SOURCE=local, mode e2e). See specs/06-quality/test-strategy.md.
 */

const ready = async (page: Page) =>
  expect(page.getByTestId('hero')).toBeVisible({ timeout: 30_000 })

test('J1 interface language and content language are independent', async ({
  page,
}) => {
  await page.goto('/en')
  await ready(page)
  await page.getByRole('link', { name: 'Stories', exact: true }).first().click()
  await expect(page.getByTestId('result-count')).toContainText('found', {
    timeout: 30_000,
  })
  await page.getByTestId('filter-content-language').selectOption('ta')
  await expect(page.getByTestId('content-card')).toHaveCount(1)
  await expect(page.getByTestId('content-card').first()).toContainText(
    'காகமும் புத்திசாலிப் பானையும்',
  )

  await page.getByTestId('content-card').first().click()
  await expect(page.getByTestId('story-reader')).toBeVisible()
  await expect(page.getByTestId('story-text')).toContainText('கோடைக்காலத்தில்')
  // Reading aloud needs a voice for the language: offered where the device has one, and otherwise the page says
  // that it cannot (a test browser has none; the voice tests give it one). Never a button that does nothing.
  await expect(
    page.getByTestId('read-aloud').or(page.getByTestId('no-voice')),
  ).toBeVisible()
  await page.getByTestId('story-next').click()
  await page.goBack()

  // switch interface language to Malayalam
  await page.getByTestId('ui-language').selectOption('ml')
  await expect(page).toHaveURL(/\/ml\/stories/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'ml')
  await expect(page.getByTestId('filter-content-language')).toHaveValue('ta')
  await expect(page.getByTestId('content-card')).toHaveCount(1)
  await expect(page.getByTestId('content-card').first()).toContainText(
    'காகமும் புத்திசாலிப் பானையும்',
  )
  await expect(page.getByRole('heading', { level: 1 })).toContainText('കഥകൾ')
})

test('J2 song playback, repeat and playlist', async ({ page }) => {
  await page.goto('/en/songs')
  test.skip(
    !(await page.evaluate(
      () => 'AudioContext' in window || 'webkitAudioContext' in window,
    )),
    'no WebAudio in this engine; the player hides Play (capability-gated)',
  )
  await page
    .getByTestId('content-card')
    .filter({ hasText: 'Little Star Lullaby' })
    .click()
  await expect(page.getByTestId('song-player')).toBeVisible()
  await expect(page.getByTestId('lyrics').locator('li')).toHaveCount(4)
  await page.getByTestId('song-play').click()
  await expect(page.getByTestId('song-stop')).toBeVisible()
  await page.getByTestId('song-stop').click()
  await expect(page.getByTestId('song-play')).toBeVisible()
  await page.getByTestId('song-repeat').click()
  await expect(page.getByTestId('song-repeat')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page.getByTestId('playlist-empty')).toBeVisible()
  await page.getByTestId('song-playlist-toggle').click()
  await expect(page.getByTestId('playlist')).toContainText(
    'Little Star Lullaby',
  )
  await page.reload()
  await expect(page.getByTestId('playlist')).toContainText(
    'Little Star Lullaby',
  ) // persisted on device
})

test('J3 games: memory flips and completes, counting gives feedback', async ({
  page,
}) => {
  await page.goto('/en/games')
  await page
    .getByTestId('content-card')
    .filter({ hasText: 'Fruit Memory Match' })
    .click()
  await page.getByTestId('game-start').click()
  const cards = page.getByTestId('memory-card')
  await expect(cards).toHaveCount(8)
  await cards.nth(0).click()
  await expect(cards.nth(0)).toHaveAttribute('data-open', 'true')
  await page.goBack()

  await page
    .getByTestId('content-card')
    .filter({ hasText: 'Count the Fireflies' })
    .click()
  await page.getByTestId('game-start').click()
  const answer = await page.locator('[data-answer]').getAttribute('data-answer')
  await page
    .getByTestId('count-option')
    .filter({ hasText: new RegExp(`^${answer}$`) })
    .click()
  await expect(page.getByText('Correct!')).toBeVisible()
})

test('J3c the colour game begins with one Start and accepts the first round', async ({
  page,
}) => {
  await page.goto('/en/games/colour-sequence-echo')
  await expect(page.getByTestId('game-start')).toBeVisible()
  // A pad lights for only 600ms, which a slow engine can miss by looking afterwards: every pad that lights is
  // noted from before the game starts.
  await page.evaluate(() => {
    const seen: number[] = []
    Object.assign(window, { litPads: seen })
    new MutationObserver(() => {
      document.querySelectorAll('[data-testid=seq-pad]').forEach((pad, i) => {
        if (pad.getAttribute('data-lit') === 'true' && seen.at(-1) !== i)
          seen.push(i)
      })
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['data-lit'],
    })
  })
  await page.getByTestId('game-start').click()
  const pads = page.getByTestId('seq-pad')
  await expect(pads).toHaveCount(4)
  // watching: the pads cannot be pressed yet, and a second "Start" is not asked for
  await expect(pads.first()).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0)
  // the first round is one colour: note which pad lit up, then press it
  const lit = await page.waitForFunction(
    () => (window as unknown as { litPads: number[] }).litPads.length > 0,
  )
  await lit.dispose()
  const index = await page.evaluate(
    () => (window as unknown as { litPads: number[] }).litPads[0]!,
  )
  await expect(pads.first()).toBeEnabled()
  await pads.nth(index).click()
  await expect(page.getByRole('status')).toContainText('Round 2')
})

test('J3b memory game can be won by an informed player', async ({ page }) => {
  await page.goto('/en/games/fruit-memory-match')
  await page.getByTestId('game-start').click()
  const cards = page.getByTestId('memory-card')
  await expect(cards).toHaveCount(8)
  // discover the layout by opening cards pairwise (mismatches close after a short delay)
  const faces: string[] = []
  for (let i = 0; i < 8; i++) {
    await cards.nth(i).click()
    faces[i] = ((await cards.nth(i).textContent()) ?? '').trim()
    if (i % 2 === 1) await page.waitForTimeout(1000)
  }
  const done = new Set<number>()
  for (let i = 0; i < 8; i++) {
    if (done.has(i)) continue
    const j = faces.findIndex(
      (f, k) => k !== i && f === faces[i] && !done.has(k),
    )
    if (j < 0) continue
    // reopen both (skip if already matched during discovery)
    if ((await cards.nth(i).getAttribute('data-matched')) !== 'true') {
      await cards.nth(i).click()
      await cards.nth(j).click()
    }
    done.add(i)
    done.add(j)
  }
  await expect(
    page.getByRole('status').filter({ hasText: 'You did it!' }),
  ).toBeVisible()
  await expect(page.getByTestId('game-completed')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('game-completed')).toBeVisible() // persisted on device
})

test('J4 explore a country', async ({ page }) => {
  await page.goto('/en/explore')
  await page.getByTestId('country-JP').click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Japan')
  await expect(
    page.getByTestId('content-card').filter({ hasText: 'Discover Japan' }),
  ).toBeVisible()
  await expect(
    page
      .getByTestId('content-card')
      .filter({ hasText: 'Cherry Blossom Breeze' }),
  ).toBeVisible()
})

test('J5 multilingual search from an English interface, plus empty state', async ({
  page,
}) => {
  await page.goto('/en/search')
  await page.getByTestId('search-input').fill('காகம்')
  await page.getByTestId('search-input').press('Enter')
  await expect(
    page
      .getByTestId('content-card')
      .filter({ hasText: 'The Crow and the Clever Pot' }),
  ).toHaveCount(1)
  await page.getByTestId('search-input').fill('さくら')
  await page.getByTestId('search-input').press('Enter')
  await expect(
    page
      .getByTestId('content-card')
      .filter({ hasText: 'Cherry Blossom Breeze' }),
  ).toHaveCount(1)
  await page.getByTestId('search-input').fill('zzzqqqxxx')
  await page.getByTestId('search-input').press('Enter')
  await expect(page.getByTestId('search-empty')).toBeVisible()
})

test('J6 filters narrow results and can be cleared', async ({ page }) => {
  await page.goto('/en/songs')
  await expect(page.getByTestId('content-card').first()).toBeVisible()
  const all = await page.getByTestId('content-card').count()
  await page.getByTestId('filter-category').selectOption('lullabies')
  await expect
    .poll(() => page.getByTestId('content-card').count())
    .toBeLessThan(all)
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect.poll(() => page.getByTestId('content-card').count()).toBe(all)
})

test('J7 Arabic switches the document to RTL', async ({ page }) => {
  await page.goto('/en')
  await ready(page)
  await page.getByTestId('ui-language').selectOption('ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'ادخل إلى كونٍ من الدهشة',
  )
  await page.getByTestId('ui-language').selectOption('en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
})

test('J8 parents: info, gate rejects wrong answer, settings hide older content', async ({
  page,
}) => {
  await page.goto('/en/parents')
  await expect(page.getByRole('heading', { name: 'Safety' })).toBeVisible()
  await expect(page.getByTestId('parent-settings')).toHaveCount(0)
  await page.getByLabel('Your answer').fill('1')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByRole('alert')).toContainText('not right')
  const q = await page.getByText(/What is \d+ \+ \d+\?/).textContent()
  const [, a, b] = q!.match(/(\d+) \+ (\d+)/)!
  await page.getByLabel('Your answer').fill(String(Number(a) + Number(b)))
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByTestId('max-age').selectOption('3')
  await page.goto('/en/stories')
  await expect(page.getByTestId('content-card').first()).toBeVisible()
  const ages = await page.getByTestId('content-card').allTextContents()
  expect(ages.length).toBeGreaterThan(0)
  for (const t of ages) expect(t).not.toMatch(/Ages [4-9]/)
})

test('J9 admin: create, translate, review and publish; workflow is enforced', async ({
  page,
}) => {
  await page.goto('/en/admin')
  await expect(page.getByTestId('admin')).toBeVisible({ timeout: 30_000 })
  // The form appears before the in-browser database has started. Starting it blocks the page for seconds,
  // and a WebKit run lost the slug typed during that window (empty field, fill reported success). The item
  // list is the "database ready" signal: type only after it, and check what the fields hold.
  await expect(page.getByTestId('admin-list')).toBeVisible()
  await page.getByTestId('new-slug').fill('e2e-brand-new-tale')
  await page.getByTestId('new-thumb').fill('/thumbs/discover-japan.svg')
  await expect(page.getByTestId('new-slug')).toHaveValue('e2e-brand-new-tale')
  await expect(page.getByTestId('new-thumb')).toHaveValue(
    '/thumbs/discover-japan.svg',
  )
  await page.getByTestId('new-create').click()
  await expect(page.getByTestId('admin-editor')).toBeVisible()
  await expect(page.getByTestId('item-status')).toHaveText('Draft')
  // draft cannot jump to published — the button is not offered
  await expect(page.getByTestId('move-published')).toHaveCount(0)
  await page.getByTestId('move-review').click()
  await expect(page.getByTestId('item-status')).toHaveText('In review')
  // publish without English translation is rejected by the database
  await page.getByTestId('move-published').click()
  await expect(page.getByTestId('admin-msg')).toContainText('English')
  await expect(page.getByTestId('item-status')).toHaveText('In review')
  // add the English translation, then publish
  await page.getByTestId('tr-title').fill('E2E Brand New Tale')
  await page.getByTestId('tr-status').selectOption('complete')
  await page.getByTestId('tr-save').click()
  await expect(page.getByTestId('admin-msg')).toContainText('Saved')
  await page.getByTestId('move-published').click()
  await expect(page.getByTestId('item-status')).toHaveText('Published')

  // it is now visible in the public catalogue (client-side nav keeps the in-browser database)
  await page.getByRole('link', { name: 'Stories', exact: true }).first().click()
  await expect(
    page.getByTestId('content-card').filter({ hasText: 'E2E Brand New Tale' }),
  ).toBeVisible()
})

test('J9b admin: category, country, age range and thumbnail are set, edited and read back', async ({
  page,
}) => {
  await page.goto('/en/admin')
  await expect(page.getByTestId('admin')).toBeVisible({ timeout: 30_000 })
  // Same readiness signal as J9: the item list means the in-browser database is up. The category and
  // country lists come from it too, and their selects stay disabled until they have loaded.
  await expect(page.getByTestId('admin-list')).toBeVisible()
  await expect(page.getByTestId('new-category')).toBeEnabled()
  await expect(page.getByTestId('new-country')).toBeEnabled()
  await page.getByTestId('new-slug').fill('e2e-details-tale')
  await page.getByTestId('new-thumb').fill('/thumbs/discover-japan.svg')
  await page.getByTestId('new-category').selectOption('fairy-tales')
  await page.getByTestId('new-country').selectOption('JP')
  await expect(page.getByTestId('new-slug')).toHaveValue('e2e-details-tale')
  await page.getByTestId('new-create').click()

  // what was chosen at creation is loaded into the details form
  await expect(page.getByTestId('details-form')).toBeVisible()
  await expect(page.getByTestId('details-category')).toHaveValue('fairy-tales')
  await expect(page.getByTestId('details-country')).toHaveValue('JP')
  await expect(page.getByTestId('details-age-min')).toHaveValue('3')
  await expect(page.getByTestId('details-age-max')).toHaveValue('10')
  await expect(page.getByTestId('details-thumb')).toHaveValue(
    '/thumbs/discover-japan.svg',
  )

  // a refused range: the message says why, and the stored values stay
  await page.getByTestId('details-age-min').fill('12')
  await page.getByTestId('details-age-max').fill('4')
  await page.getByTestId('details-save').click()
  await expect(
    page.getByRole('alert').filter({ hasText: 'Ages must be whole numbers' }),
  ).toBeVisible()
  await expect(page.getByTestId('details-age-min')).toHaveAttribute(
    'aria-invalid',
    'true',
  )

  // a new range, category, country and thumbnail, saved together
  await page.getByTestId('details-age-min').fill('11')
  await page.getByTestId('details-age-max').fill('12')
  await page.getByTestId('details-category').selectOption('animal-tales')
  await page.getByTestId('details-country').selectOption('EG')
  await page.getByTestId('details-thumb').fill('/thumbs/discover-egypt.svg')
  await expect(page.getByTestId('thumb-new')).toBeVisible()
  await expect(
    page.getByTestId('thumb-current').locator('img'),
  ).toHaveAttribute('src', '/thumbs/discover-japan.svg')
  await page.getByTestId('details-save').click()
  await expect(page.getByTestId('admin-msg')).toContainText('Saved')

  // read back from the database: the form is rebuilt from the reloaded item
  await expect(page.getByTestId('details-age-min')).toHaveValue('11')
  await expect(page.getByTestId('details-age-max')).toHaveValue('12')
  await expect(page.getByTestId('details-category')).toHaveValue('animal-tales')
  await expect(page.getByTestId('details-country')).toHaveValue('EG')
  await expect(page.getByTestId('details-thumb')).toHaveValue(
    '/thumbs/discover-egypt.svg',
  )
  await expect(page.getByTestId('thumb-new')).toHaveCount(0)
  await expect(
    page.getByTestId('thumb-current').locator('img'),
  ).toHaveAttribute('src', '/thumbs/discover-egypt.svg')
})

test('J10 every header navigation link loads a real page', async ({ page }) => {
  // Nine full page loads, each re-initializing the in-browser database: slow engines need headroom.
  test.setTimeout(240_000)
  await page.goto('/en')
  await ready(page)
  const hrefs = await page
    .getByRole('navigation', { name: 'Main navigation' })
    .locator('a')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href')!))
  expect(hrefs.length).toBe(9)
  for (const href of hrefs) {
    await page.goto(href)
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByTestId('not-found')).toHaveCount(0)
    await expect(page.getByTestId('error')).toHaveCount(0)
  }
})

test('J11 create: drawing board and story starter work', async ({ page }) => {
  await page.goto('/en/create/draw-your-dream-animal')
  await expect(page.getByTestId('drawing-board')).toBeVisible()
  const canvas = page.getByRole('img', { name: 'Drawing board' })
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + 50, box.y + 50)
  await page.mouse.down()
  await page.mouse.move(box.x + 200, box.y + 150, { steps: 5 })
  await page.mouse.up()
  const painted = await canvas.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    let nonWhite = 0
    for (let i = 0; i < d.length; i += 4)
      if (d[i] !== d[0] || d[i + 1] !== d[1]) nonWhite++
    return nonWhite
  })
  expect(painted).toBeGreaterThan(100)

  await page.goto('/en/create/story-starter-adventure')
  await page.getByRole('button', { name: 'Give me an idea' }).click()
  await expect(page.getByTestId('story-idea')).toBeVisible()
})

test('J12 unknown story shows not-found, not a blank page', async ({
  page,
}) => {
  await page.goto('/en/stories/no-such-story')
  await expect(page.getByTestId('not-found')).toBeVisible({ timeout: 30_000 })
})

test('J13 age-band filter shows only items that overlap the chosen band (AGE-1)', async ({
  page,
}) => {
  await page.goto('/en/stories')
  await expect(page.getByTestId('content-card').first()).toBeVisible()
  const options = await page
    .getByTestId('filter-age')
    .locator('option')
    .allTextContents()
  expect(options).toEqual([
    'Any age',
    'Ages 0–3',
    'Ages 4–6',
    'Ages 7–9',
    'Ages 10–12',
  ])
  const all = await page.getByTestId('content-card').count()
  await page.getByTestId('filter-age').selectOption('10-12')
  await expect
    .poll(() => page.getByTestId('content-card').count())
    .toBeLessThan(all)
  const chips = await page
    .getByTestId('content-card')
    .locator('.wv-chip')
    .allTextContents()
  const ranges = chips
    .map((c) => /Ages (\d+)–(\d+)/.exec(c))
    .filter((m): m is RegExpExecArray => !!m)
  for (const m of ranges) expect(Number(m[2])).toBeGreaterThanOrEqual(10)
})
