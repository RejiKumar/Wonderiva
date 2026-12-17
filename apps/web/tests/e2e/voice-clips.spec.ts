import { expect, test, type Page } from '@playwright/test'

/**
 * The recorded voices (public/voice, made by scripts/gen-voice.mjs) are played by the real browser engines: every
 * recording of every story page and song is fetched, decoded and played to its end, in the order of the story, as
 * long as the recording says. Playback is sped up so that it takes minutes; a test browser has no speakers, so
 * what a recording sounds like is for people to judge.
 */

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
}
declare global {
  interface Window {
    __heard: Heard[]
  }
}

// WebKit reports the progress of playback a few times a second: faster than this, a line of a song that lasts
// under half a second goes by unseen
const SPEED = 2

async function listen(page: Page) {
  await page.addInitScript((speed) => {
    window.__heard = []
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const heard = { src: this.src, duration: 0, ended: false, paused: false }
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
      return play.call(this)
    }
  }, SPEED)
}

const heard = (page: Page) => page.evaluate(() => window.__heard)

async function manifestOf(page: Page): Promise<Manifest> {
  const response = await page.request.get('/voice/manifest.json')
  expect(response.ok(), 'the list of recordings is served').toBe(true)
  return (await response.json()) as Manifest
}

const path = (src: string) => new URL(src).pathname

test.describe('recorded stories', () => {
  test('every page of every story, in every language, is fetched, decoded and played to its end in order', async ({
    page,
  }) => {
    test.setTimeout(1_200_000)
    await listen(page)
    const manifest = await manifestOf(page)
    let played = 0
    for (const [slug, langs] of Object.entries(manifest.clips)) {
      for (const [lang, byVoice] of Object.entries(langs)) {
        for (const voice of VOICES) {
          const clips = byVoice[voice]
          if (!clips?.pages) continue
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
          await page.getByTestId('story-end').waitFor({ timeout: 120_000 })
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
        }
      }
    }
    expect(played).toBeGreaterThan(160)
  })

  test('Stop ends the recording, and the next page does not start', async ({
    page,
  }) => {
    await listen(page)
    await page.goto('/en/stories/the-crow-and-the-clever-pot')
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    await page.getByTestId('read-stop').click()
    await page.waitForTimeout(2500)
    const got = await heard(page)
    expect(got).toHaveLength(1)
    expect(got[0]!.paused).toBe(true)
    await expect(page.getByTestId('read-aloud')).toBeVisible()
  })

  test('leaving the story ends the recording', async ({ page }) => {
    await listen(page)
    await page.addInitScript(() => {
      // one page lasts long enough to be left in the middle of it
      const speed = 0.25
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        this.playbackRate = speed
        return play.call(this)
      }
    })
    await page.goto('/en/stories/the-crow-and-the-clever-pot')
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    await page.locator('.wv-crumb').click()
    await expect(page.getByTestId('result-count')).toBeVisible()
    await page.waitForTimeout(2500)
    const got = await heard(page)
    expect(got).toHaveLength(1)
    expect(got[0]!.paused).toBe(true)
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
  test('every song, in every language, plays to its end, and each line is lit in its turn', async ({
    page,
  }) => {
    test.setTimeout(1_200_000)
    await listen(page)
    const manifest = await manifestOf(page)
    let played = 0
    for (const [slug, langs] of Object.entries(manifest.clips)) {
      for (const [lang, byVoice] of Object.entries(langs)) {
        for (const voice of VOICES) {
          const song = byVoice[voice]?.song
          if (!song) continue
          await page.goto(`/en/songs/${slug}`)
          await page.getByTestId(`lang-${lang}`).click()
          await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute(
            'aria-pressed',
            'true',
          )
          await expect(page.getByTestId('lyrics')).toHaveAttribute('lang', lang)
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
          expect(got[0]!.ended).toBe(true)
          expect(Math.abs(got[0]!.duration - song.seconds)).toBeLessThan(0.6)
          const lit = await page.evaluate(
            () => (window as unknown as { lit: number[] }).lit,
          )
          expect(lit, `${slug} in ${lang}: lines lit`).toEqual(
            song.lines!.map((_, i) => i),
          )
          played++
        }
      }
    }
    expect(played).toBeGreaterThan(14)
  })

  test('Stop ends the song', async ({ page }) => {
    await listen(page)
    await page.goto('/en/songs/little-star-lullaby')
    await page.getByTestId('song-play').click()
    await expect.poll(async () => (await heard(page)).length).toBe(1)
    await page.getByTestId('song-stop').click()
    await expect(page.getByTestId('song-play')).toBeVisible()
    const got = await heard(page)
    expect(got[0]!.paused).toBe(true)
    expect(got[0]!.ended).toBe(false)
  })
})
