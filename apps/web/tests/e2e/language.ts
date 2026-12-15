import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, type Route } from '@playwright/test'

/** Shared by the language specs (I18N-9, ACC-10). */
export type Strings = {
  nav: { home: string; interfaceLanguage: string }
  common: { languageFailed: string; retry: string; reload: string }
  auth: { resetTitle: string; passwordUpdated: string }
  parentArea: {
    title: string
    languageSaved: string
    languageNotSaved: string
    languageSaving: string
  }
}

export const strings = (code: string) =>
  JSON.parse(
    readFileSync(
      join(process.cwd(), 'src/i18n/locales', code, 'common.json'),
      'utf8',
    ),
  ) as Strings

type Mode = 'hold' | 'abort' | 'missing' | 'pass'

/**
 * Takes control of the download of one language bundle (the imported chunk and the file fetched on retry),
 * so a test decides when and how it ends. Needs the service worker blocked.
 */
export async function controlBundle(page: Page, code: string, mode: Mode) {
  const marker = strings(code).nav.interfaceLanguage
  const escaped = [...marker]
    .map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
    .join('')
  const state = { mode }
  const requests: string[] = []
  const held: Array<() => Promise<void>> = []
  const refusals: Array<() => Promise<void>> = []

  await page.route('**/assets/common-*', async (route: Route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (
      !body.includes(marker) &&
      !body.toLowerCase().includes(escaped.toLowerCase())
    )
      return route.fallback()
    requests.push(route.request().url())
    if (state.mode === 'abort') return route.abort()
    if (state.mode === 'missing')
      return route.fulfill({ status: 404, body: 'gone' })
    if (state.mode === 'pass') return route.fulfill({ response, body })
    held.push(() => route.fulfill({ response, body }))
    refusals.push(() => route.abort())
  })

  return {
    requests,
    set(next: Mode) {
      state.mode = next
    },
    requested: () => expect.poll(() => requests.length).toBeGreaterThan(0),
    /** Lets the held download fail. */
    async drop() {
      await expect.poll(() => refusals.length).toBeGreaterThan(0)
      state.mode = 'abort'
      held.length = 0
      for (const refuse of refusals.splice(0)) await refuse()
    },
    /** Lets the held download finish and waits until the app has had it. */
    async release() {
      await expect.poll(() => held.length).toBeGreaterThan(0)
      // From now on this bundle arrives, whoever asks: WebKit sometimes requests it a second time for the
      // import below, and a request held after the release would never be answered.
      state.mode = 'pass'
      const url = requests[0]!
      const delivered = page.waitForEvent(
        'requestfinished',
        (r) => r.url() === url,
      )
      for (const finish of held.splice(0)) await finish()
      await delivered
      // The module resolves after the app's own continuation has run.
      await page.evaluate((module) => import(module).then(() => true), url)
    },
  }
}

/** Address bar aside, everything a reader sees agrees on one language. */
export async function expectShown(page: Page, code: string) {
  await expect(page.locator('html')).toHaveAttribute('lang', code)
  await expect(page.locator('html')).toHaveAttribute(
    'dir',
    code === 'ar' ? 'rtl' : 'ltr',
  )
  await expect(page.locator('.wv-nav a').first()).toHaveText(
    strings(code).nav.home,
  )
  await expect(page.getByTestId('ui-language')).toHaveValue(code)
}

/** The notice's actions are on screen now, with nothing lying over them. */
export async function expectActionsReachable(page: Page) {
  for (const id of ['language-retry', 'language-reload']) {
    const button = page.getByTestId(id)
    await expect(button).toBeInViewport({ ratio: 1 })
    expect(
      await button.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const top = document.elementFromPoint(
          box.x + box.width / 2,
          box.y + box.height / 2,
        )
        return el.contains(top)
      }),
      `${id} is covered`,
    ).toBe(true)
  }
}

/**
 * Waits two frames, so that anything the page has already queued has run: a notice that is about to be
 * removed is gone before it is asserted.
 */
export const settled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  )

export const noSidewaysScroll = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )

/** The version the database records with a write: a new one every time, worded as PostgREST words it. */
let versions = 0
const nextVersion = () =>
  `2026-11-28T00:00:00.${String(++versions).padStart(6, '0')}+00:00`

/**
 * The simulated `parents` row of the signed-in grown-up, with every write recorded. Like the database, it applies
 * a write that names a version only while the row still has that version, at the moment it is answered.
 */
export async function accountRow(
  page: Page,
  row: { language: string; language_selected_at: string | null },
) {
  const writes: string[] = []
  /** The version each write named, as it arrived (`eq.<version>` or `is.null`). */
  const named: Array<string | null> = []
  let reads = 0
  let failReads = false
  let heldReads: Array<() => Promise<void>> | null = null
  let heldWrites: Array<(confirmed: boolean) => Promise<void>> | null = null
  await page.route('**/rest/v1/parents**', (route) => {
    const reply = (rows: unknown[]) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(rows),
      })
    const query = new URL(route.request().url()).searchParams
    if (route.request().method() === 'PATCH') {
      const { language } = route.request().postDataJSON() as {
        language: string
      }
      writes.push(language)
      const version = query.get('language_selected_at')
      named.push(version)
      const confirm = () => {
        const held =
          row.language_selected_at === null
            ? 'is.null'
            : `eq.${row.language_selected_at}`
        if (version !== null && version !== held) return reply([])
        row.language = language
        row.language_selected_at = nextVersion()
        return reply([{ id: 'parent-1', ...row }])
      }
      // a refused update answers with no row, and changes nothing
      if (heldWrites)
        return void heldWrites.push((ok) => (ok ? confirm() : reply([])))
      return confirm()
    }
    // A save looks up the version without asking for the language: it is not a read of the saved language.
    const columns = query.get('select')?.split(',') ?? []
    const looking = !columns.includes('language')
    if (!looking) reads++
    if (failReads) return route.fulfill({ status: 500, body: '{}' })
    if (looking)
      return reply([
        { id: 'parent-1', language_selected_at: row.language_selected_at },
      ])
    const asAsked = [{ id: 'parent-1', ...row }]
    if (heldReads) return void heldReads.push(() => reply(asAsked))
    return reply(asAsked)
  })
  return {
    row,
    writes,
    named,
    reads: () => reads,
    failReads(value: boolean) {
      failReads = value
    },
    /**
     * From now on the test answers each save, confirmed or refused: the oldest waiting one, or the one at
     * `index` among those waiting.
     */
    holdWrites() {
      const waiting: Array<(confirmed: boolean) => Promise<void>> = []
      heldWrites = waiting
      return async (confirmed: boolean, index = 0) => {
        await expect.poll(() => waiting.length).toBeGreaterThan(index)
        await waiting.splice(index, 1)[0]!(confirmed)
      }
    },
    /** From now on the test decides when a read is answered. */
    holdReads() {
      const waiting: Array<() => Promise<void>> = []
      heldReads = waiting
      return async () => {
        await expect.poll(() => waiting.length).toBeGreaterThan(0)
        await waiting.shift()!()
      }
    },
  }
}

/** axe-core WCAG 2.2 A/AA violations of the page as it is now. */
export async function violations(page: Page) {
  // A page that is still fading in has colours in between, and the contrast rule reads them: wait until the
  // animations that end have ended (the same wait notice-focus.spec uses). The rules and tags are unchanged.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    ),
  )
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  return results.violations.map(
    (v) => v.id + ': ' + v.nodes.map((n) => n.target.join(' ')).join(' | '),
  )
}
