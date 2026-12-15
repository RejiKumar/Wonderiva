import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** Accessibility, responsive and motion audits (A11Y-1..4, NFR-4). */

const pages = [
  { name: 'home', path: '/en', wait: 'hero' },
  { name: 'stories', path: '/en/stories', wait: 'result-count' },
  {
    name: 'story',
    path: '/en/stories/the-crow-and-the-clever-pot',
    wait: 'story-reader',
  },
  { name: 'song', path: '/en/songs/little-star-lullaby', wait: 'song-player' },
  { name: 'game', path: '/en/games/animal-memory-match', wait: 'game-view' },
  { name: 'explore', path: '/en/explore', wait: 'country-JP' },
  { name: 'search', path: '/en/search', wait: 'search-input' },
  { name: 'parents', path: '/en/parents', wait: 'parent-gate' },
  {
    name: 'create',
    path: '/en/create/colour-the-rangoli',
    wait: 'colouring-page',
  },
  { name: 'admin', path: '/en/admin', wait: 'admin' },
  { name: 'arabic home', path: '/ar', wait: 'hero' },
  { name: 'tamil home', path: '/ta', wait: 'hero' },
]

async function open(page: Page, path: string, wait: string) {
  await page.goto(path)
  await expect(page.getByTestId(wait)).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(300)
}

test.describe('axe-core WCAG 2.2 A/AA scan', () => {
  for (const p of pages) {
    test(p.name, async ({ page }) => {
      await open(page, p.path, p.wait)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      const summary = results.violations.map(
        (v) =>
          `${v.id}: ${v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(' | ')}`,
      )
      expect(summary).toEqual([])
    })
  }
})

test.describe('no horizontal scroll at 360/768/1280', () => {
  for (const width of [360, 768, 1280]) {
    for (const p of pages.slice(0, 9)) {
      test(`${p.name} @${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 })
        await open(page, p.path, p.wait)
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        )
        expect(overflow).toBeLessThanOrEqual(1)
      })
    }
  }
})

test('interactive targets in the header are at least 44px tall @360', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page, '/en', 'hero')
  const small = await page
    .locator('header a, header select, header button')
    .evaluateAll((els) =>
      els
        .map((e) => ({
          t: (e.textContent ?? '').trim().slice(0, 20),
          h: Math.round(e.getBoundingClientRect().height),
        }))
        .filter((x) => x.h < 43),
    )
  expect(small).toEqual([])
})

/**
 * The automated scan cannot judge text over the hero's star layer (it reports "incomplete", not a violation), so
 * the filled buttons are measured here: their text against their own background. A link styled as a button once
 * took the paragraph colour instead of the button's, which left "Start exploring" pale on yellow.
 */
for (const target of [
  { name: 'home', path: '/en', wait: 'hero' },
  { name: 'game', path: '/en/games/animal-memory-match', wait: 'game-view' },
  {
    name: 'create',
    path: '/en/create/colour-the-rangoli',
    wait: 'colouring-page',
  },
])
  test(`filled buttons are readable: ${target.name}`, async ({ page }) => {
    await open(page, target.path, target.wait)
    const weak = await page.locator('.wv-btn').evaluateAll((els) => {
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number)
      const lum = ([r, g, b]: number[]) => {
        const f = (v: number) => {
          const x = v / 255
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
        }
        return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!)
      }
      return els
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => {
          const s = getComputedStyle(e)
          const bg = rgb(s.backgroundColor)
          return { e, s, bg }
        })
        .filter(({ bg }) => bg.length < 4 || bg[3] === 1) // filled, not see-through
        .map(({ e, s, bg }) => {
          const [a, b] = [lum(rgb(s.color)), lum(bg)].sort((x, y) => y - x)
          return {
            text: (e.textContent ?? '').trim().slice(0, 24),
            ratio: Math.round(((a! + 0.05) / (b! + 0.05)) * 10) / 10,
          }
        })
        .filter((x) => x.ratio < 4.5)
    })
    expect(weak).toEqual([])
  })

test('keyboard: skip link works and every tab stop shows a focus ring', async ({
  page,
}) => {
  await open(page, '/en', 'hero')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main')).toBeFocused()

  await page.goto('/en/search')
  await expect(page.getByTestId('search-input')).toBeVisible({
    timeout: 30_000,
  })
  const noRing: string[] = []
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const s = getComputedStyle(el)
      return {
        name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName)
          .trim()
          .slice(0, 24),
        ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
      }
    })
    if (info && !info.ring) noRing.push(info.name)
  }
  expect(noRing).toEqual([])
})

test('reduced motion removes decorative animation sitewide', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  await open(page, '/en', 'hero')
  const animated = await page.evaluate(
    () =>
      [...document.querySelectorAll('.wv-root *')].filter((e) => {
        const s = getComputedStyle(e)
        return (
          s.animationName !== 'none' && parseFloat(s.animationDuration) > 0.01
        )
      }).length,
  )
  expect(animated).toBe(0)
  await ctx.close()
})

test('text can be enlarged to 200% without loss of content', async ({
  page,
}) => {
  await open(page, '/en', 'hero')
  await page.addStyleTag({ content: 'html { font-size: 200% !important; }' })
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(1)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('page makes no third-party requests (SEC-2, SEC-6)', async ({ page }) => {
  const origins = new Set<string>()
  page.on('request', (r) => origins.add(new URL(r.url()).origin))
  await open(page, '/en/stories', 'result-count')
  const own = new URL(page.url()).origin
  expect(
    [...origins].filter(
      (o) => o !== own && !o.startsWith('data:') && !o.startsWith('blob:'),
    ),
  ).toEqual([])
})
