import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { signIn } from './helpers'

/**
 * Decision task 6a / design D10: capture every screen at the three widths into
 * `screenshots/` (gitignored). Signed-in parent states use the fake local
 * Supabase env baked into the preview webServer plus route interception — no
 * traffic ever leaves the machine.
 */

const outDir = join(process.cwd(), 'screenshots')
const viewports = [
  { name: '360', width: 360, height: 740 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 900 },
]

const screens = [
  { name: 'home', path: '/en', testId: 'hero' },
  { name: 'stories', path: '/en/stories', testId: 'result-count' },
  {
    name: 'story',
    path: '/en/stories/the-crow-and-the-clever-pot',
    testId: 'story-reader',
  },
  {
    name: 'song',
    path: '/en/songs/little-star-lullaby',
    testId: 'song-player',
  },
  { name: 'game', path: '/en/games/animal-memory-match', testId: 'game-view' },
  { name: 'explore', path: '/en/explore', testId: 'country-JP' },
  { name: 'search', path: '/en/search', testId: 'search-input' },
  { name: 'parents', path: '/en/parents', testId: 'parent-gate' },
  { name: 'admin', path: '/en/admin', testId: 'admin' },
  { name: 'arabic-rtl', path: '/ar', testId: 'hero' },
  { name: 'sign-in', path: '/parent', testId: 'sign-in' },
  { name: 'not-found', path: '/en/does-not-exist', testId: 'not-found' },
  { name: 'parent-area', path: '/parent', testId: 'parent-area', signIn: true },
]

test.beforeAll(() => {
  mkdirSync(outDir, { recursive: true })
})

for (const viewport of viewports) {
  for (const screen of screens) {
    test(`${screen.name} @ ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      })
      if (screen.signIn) await signIn(page)
      else await page.goto(screen.path)

      await expect(page.getByTestId(screen.testId)).toBeVisible()
      await page.screenshot({
        path: join(outDir, `${screen.name}-${viewport.name}.png`),
        fullPage: true,
      })
    })
  }
}
