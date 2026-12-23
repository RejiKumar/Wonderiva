import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { subscribed } from './helpers'

/**
 * The recorded voices (public/voice, made by scripts/gen-voice.mjs) are played by the real browser engines: every
 * recording of every story page and song is fetched, decoded and played to its end, in the order of the story, as
 * long as the recording says. Playback is sped up so that it takes minutes; a test browser has no speakers, so
 * what a recording sounds like is for people to judge.
 */

// every item is played here, the premium ones too (SUB-2): this device has a subscription
test.beforeEach(({ page }) => subscribed(page))

interface Clip {
  src: string
  seconds: number
  lines?: { start: number; end: number }[]
}
type Voice = 'woman' | 'man'
const VOICES: Voice[] = ['woman', 'man']
interface Manifest {
  clips: Record<
    string,
    Record<string, Partial<Record<Voice, { pages?: Clip[]; song?: Clip }>>>
  >
}
interface Heard {
  src: string
  duration: number
  ended: boolean
  paused: boolean
  // the times of the recording that the browser reported, as it played
  samples: number[]
}
declare global {
  interface Window {
    __heard: Heard[]
  }
}

// WebKit reports the progress of playback a few times a second: faster than this, a line of a song that lasts
// under half a second goes by unseen
const SPEED = 2

async function listen(page: Page, speed = SPEED) {
  await page.addInitScript((speed) => {
    window.__heard = []
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const heard = {
        src: this.src,
        duration: 0,
        ended: false,
        paused: false,
        samples: [] as number[],
      }
      window.__heard.push(heard)
      this.playbackRate = speed
      this.addEventListener(
        'loadedmetadata',
        () => (heard.duration = this.duration),
      )
      this.addEventListener('ended', () => {
        heard.ended = true
        heard.duration = this.duration
      })
      this.addEventListener('pause', () => (heard.paused = true))
      this.addEventListener('timeupdate', () =>
        heard.samples.push(this.currentTime),
      )
      return play.call(this)
    }
  }, speed)
}

const heard = (page: Page) => page.evaluate(() => window.__heard)

/** What was recorded, read where it is kept, so that there is one test for each language. */
const manifest = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/voice/manifest.json'), 'utf8'),
) as Manifest
const LANGS = [
  ...new Set(
    Object.values(manifest.clips).flatMap((langs) => Object.keys(langs)),
  ),
]

const path = (src: string) => new URL(src).pathname

test.describe('recorded stories', () => {
  // One test for each language and voice: a language's recordings last over ten minutes in English, longer than one
  // test may take on a slow machine, and a stall in one voice then fails only that voice.
  for (const lang of LANGS)
    for (const only of VOICES) {
      test(`every page of every story in ${lang}, in the ${only} voice, is fetched, decoded and played to its end in order`, async ({
        context,
      }) => {
        test.setTimeout(600_000)
        let played = 0
        for (const [slug, langs] of Object.entries(manifest.clips)) {
          for (const voice of [only]) {
            const clips = langs[lang]?.[voice]
            if (!clips?.pages) continue
            // a tab for each story: WebKit has lost one tab that played a language for over ten minutes
            const page = await context.newPage()
            await subscribed(page)
            await listen(page)
            await page.goto(`/en/stories/${slug}`)
            await page.getByTestId(`lang-${lang}`).click()
            await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute(
              'aria-pressed',
              'true',
            )
            await expect(page.getByTestId('story-text')).toBeVisible()
            await page.getByTestId(`voice-${voice}`).click()
            await page.evaluate(() => (window.__heard = []))
            await page.getByTestId('read-aloud').click()
            await page
              .getByTestId('story-end')
              .waitFor({ timeout: 120_000 })
              .catch(async (error: unknown) => {
                // say where the reading stopped, so that a failure on a slow machine can be told from a real one
                const state = await heard(page)
                  .then((all) =>
                    all.map((h) => ({
                      src: h.src.split('/').pop(),
                      duration: h.duration,
                      ended: h.ended,
                      paused: h.paused,
                      updates: h.samples.length,
                      last: h.samples.at(-1),
                    })),
                  )
                  .catch(() => 'the page was gone')
                throw new Error(
                  `${slug} in ${lang}, ${voice}: the reading did not reach its end. Clips heard: ${JSON.stringify(state)}`,
                  { cause: error },
                )
              })
            const got = await heard(page)
            expect(
              got.map((h) => path(h.src)),
              `${slug} in ${lang}, ${voice}`,
            ).toEqual(clips.pages.map((c) => `/${c.src}`))
            got.forEach((h, i) => {
              const recorded = clips.pages![i]!.seconds
              expect(h.ended, `${h.src} played to its end`).toBe(true)
              // the length the browser decoded is the length that was recorded
              expect(
                Math.abs(h.duration - recorded),
                `${h.src} length`,
              ).toBeLessThan(0.6)
              played++
            })
            await page.close()
          }
        }
        // all that was recorded in this language was played, none left out
        const recorded = Object.values(manifest.clips).flatMap((langs) =>
          [only].flatMap((v) => langs[lang]?.[v]?.pages ?? []),
        )
        expect(recorded.length).toBeGreaterThan(0)
        expect(played).toBe(recorded.length)
      })
    }

  test('Stop ends the recording, and the next page does not start', async ({
    page,
  }) => {
    // slowly, so that a page lasts long enough to be stopped in the middle of it, on a slow machine too
    await listen(page, 0.25)
    await page.goto('/en/stories/the-crow-and-the-clever-pot')
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    await page.getByTestId('read-stop').click()
    // the browser says that it paused a moment after it did
    await expect.poll(async () => (await heard(page))[0]?.paused).toBe(true)
    await page.waitForTimeout(2500)
    const got = await heard(page)
    expect(got).toHaveLength(1)
    await expect(page.getByTestId('read-aloud')).toBeVisible()
  })

  test('leaving the story ends the recording', async ({ page }) => {
    // one page lasts long enough to be left in the middle of it
    await listen(page, 0.25)
    await page.goto('/en/stories/the-crow-and-the-clever-pot')
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    await page.locator('.wv-crumb').click()
    await expect(page.getByTestId('result-count')).toBeVisible()
    await expect.poll(async () => (await heard(page))[0]?.paused).toBe(true)
    await page.waitForTimeout(2500)
    expect(await heard(page)).toHaveLength(1)
  })

  test('a woman or a man is chosen, played, and remembered on the next visit', async ({
    page,
  }) => {
    await listen(page)
    await page.goto('/en/stories/the-crow-and-the-clever-pot')
    await expect(page.getByTestId('voice-woman')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.getByTestId('voice-man').click()
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    expect(path((await heard(page))[0]!.src)).toContain('/man/')
    await page.getByTestId('read-stop').click()
    await page.reload()
    await expect(page.getByTestId('voice-man')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.goto('/en/songs/little-star-lullaby')
    await expect(page.getByTestId('voice-man')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.getByTestId('voice-woman').click()
    await page.getByTestId('song-play').click()
    // a new page: what was heard before it is forgotten
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    expect(path((await heard(page))[0]!.src)).toContain('/woman/')
  })

  test('a story read aloud needs no voice of the device', async ({ page }) => {
    // the device has no voice for Tamil at all, and the recording is played regardless of it
    await listen(page)
    await page.goto('/en/stories')
    await page.getByTestId('filter-content-language').selectOption('ta')
    await page.getByTestId('content-card').first().click()
    await expect(page.getByTestId('read-aloud')).toBeVisible()
    await expect(page.getByTestId('no-voice')).toHaveCount(0)
  })
})

test.describe('recorded songs', () => {
  // a language with no song has nothing to play
  const withSongs = LANGS.filter((l) =>
    Object.values(manifest.clips).some((langs) => langs[l]?.woman?.song),
  )
  for (const lang of withSongs) {
    test(`every song in ${lang}, in both voices, plays to its end, and each line is lit in its turn`, async ({
      page,
    }) => {
      test.setTimeout(600_000)
      await listen(page)
      let played = 0
      for (const [slug, langs] of Object.entries(manifest.clips)) {
        {
          for (const voice of VOICES) {
            const song = langs[lang]?.[voice]?.song
            if (!song) continue
            await page.goto(`/en/songs/${slug}`)
            await page.getByTestId(`lang-${lang}`).click()
            await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute(
              'aria-pressed',
              'true',
            )
            await expect(page.getByTestId('lyrics')).toHaveAttribute(
              'lang',
              lang,
            )
            await page.getByTestId(`voice-${voice}`).click()
            await page.evaluate(() => {
              window.__heard = []
              ;(window as unknown as { lit: number[] }).lit = []
              new MutationObserver(() => {
                const k = [
                  ...document.querySelectorAll('[data-testid=lyrics] li'),
                ].findIndex((l) => l.getAttribute('aria-current') === 'true')
                const lit = (window as unknown as { lit: number[] }).lit
                if (k >= 0 && lit.at(-1) !== k) lit.push(k)
              }).observe(document.querySelector('[data-testid=lyrics]')!, {
                subtree: true,
                attributes: true,
                attributeFilter: ['aria-current'],
              })
            })
            await page.getByTestId('song-play').click()
            await expect(page.getByTestId('song-play')).toBeVisible({
              timeout: 120_000,
            })
            const got = await heard(page)
            expect(
              got.map((h) => path(h.src)),
              `${slug} in ${lang}, ${voice}`,
            ).toEqual([`/${song.src}`])
            // the browser says that it ended a moment after the page shows Play again
            await expect
              .poll(async () => (await heard(page))[0]?.ended)
              .toBe(true)
            expect(Math.abs(got[0]!.duration - song.seconds)).toBeLessThan(0.6)
            const lit = await page.evaluate(
              () => (window as unknown as { lit: number[] }).lit,
            )
            // a browser tells the time of a recording a few times a second, and no more often when it is sped up: the
            // lines lit are those that it told a time within, in the order of the song, and none is missed that it did
            const seen = [
              ...new Set(
                got[0]!.samples
                  .map((t) =>
                    song.lines!.findIndex((l) => t >= l.start && t < l.end),
                  )
                  .filter((k) => k >= 0),
              ),
            ]
            expect(lit, `${slug} in ${lang}, ${voice}: lines lit`).toEqual(seen)
            // every line but the last must have been told of: the last begins in the last moments of a song, and a
            // browser may report the end of the recording before a time inside it
            expect(
              lit.length,
              `${slug} in ${lang}, ${voice}: lines lit`,
            ).toBeGreaterThanOrEqual(song.lines!.length - 1)
            played++
          }
        }
      }
      const recorded = Object.values(manifest.clips).flatMap((langs) =>
        VOICES.flatMap((v) => langs[lang]?.[v]?.song ?? []),
      )
      expect(recorded.length).toBeGreaterThan(0)
      expect(played).toBe(recorded.length)
    })
  }

  test('Stop ends the song', async ({ page }) => {
    await listen(page)
    await page.goto('/en/songs/little-star-lullaby')
    await page.getByTestId('song-play').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    await page.getByTestId('song-stop').click()
    await expect(page.getByTestId('song-play')).toBeVisible()
    // the browser says that it paused a moment after it did
    await expect.poll(async () => (await heard(page))[0]?.paused).toBe(true)
    expect((await heard(page))[0]!.ended).toBe(false)
  })
})
