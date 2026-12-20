import { expect, test, type Page } from '@playwright/test'
import { subscribed } from './helpers'
import { planSinging } from '../../src/lib/sing'
// @ts-expect-error plain script, no declarations
import { items } from '../../../../supabase/seed/catalogue.mjs'

/**
 * Stories are read aloud and songs are sung. A test browser has no voices and no speakers, so these tests give the
 * page a voice that writes down what it is asked to say, and check what was said: which words, in which language,
 * in which order, and in time with the tune. What a real voice sounds like is for people to judge on a real device.
 */

// the page's service worker must not answer for the recordings that these tests hide
test.use({ serviceWorkers: 'block' })
// every item is read here, the premium ones too (SUB-2): this device has a subscription
test.beforeEach(({ page }) => subscribed(page))

interface Said {
  text: string
  lang: string
  voice: string | null
  rate: number
  pitch: number
  at: number
}
declare global {
  interface Window {
    __said: Said[]
    __notes: number
  }
}

const ALL = [
  'en-US',
  'ta-IN',
  'ml-IN',
  'hi-IN',
  'ar-SA',
  'es-ES',
  'fr-FR',
  'ja-JP',
  'zh-CN',
]

/**
 * `voices`: the languages the device has a voice for. `delay`: how long a spoken utterance lasts.
 * These tests are of the browser's own voice, which is used where there is no recording: the recordings are hidden
 * from the page (they are played, and tested, in voice-clips.spec.ts).
 */
async function giveVoice(
  page: Page,
  { voices = ALL, delay = 5 }: { voices?: string[]; delay?: number } = {},
) {
  await page.route('**/voice/manifest.json', (route) =>
    route.fulfill({ status: 404, body: 'none' }),
  )
  await page.addInitScript(
    ({ voices, delay }) => {
      window.__said = []
      window.__notes = 0
      class Utterance {
        text: string
        lang = ''
        rate = 1
        pitch = 1
        voice: { lang: string } | null = null
        onend: (() => void) | null = null
        onerror: (() => void) | null = null
        constructor(text: string) {
          this.text = text
        }
      }
      let current: Utterance | null = null
      const synth = {
        speak(u: Utterance) {
          window.__said.push({
            text: u.text,
            lang: u.lang,
            voice: u.voice?.lang ?? null,
            rate: u.rate,
            pitch: u.pitch,
            at: performance.now(),
          })
          current = u
          setTimeout(() => {
            if (current !== u) return
            current = null
            u.onend?.()
          }, delay)
        },
        cancel() {
          current = null
        },
        getVoices: () => voices.map((lang) => ({ lang, name: lang })),
        addEventListener() {},
        removeEventListener() {},
      }
      Object.defineProperty(window, 'speechSynthesis', {
        value: synth,
        configurable: true,
      })
      Object.defineProperty(window, 'SpeechSynthesisUtterance', {
        value: Utterance,
        configurable: true,
      })
      // count the notes of the tune: a test browser has no speakers either
      const Real = window.AudioContext
      if (Real)
        window.AudioContext = class extends Real {
          createOscillator() {
            window.__notes++
            return super.createOscillator()
          }
        }
    },
    { voices, delay },
  )
}

const said = (page: Page) => page.evaluate(() => window.__said)

async function slugs(page: Page, section: string) {
  await page.goto(`/en/${section}`)
  await expect(page.getByTestId('content-card').first()).toBeVisible()
  return page
    .getByTestId('content-card')
    .evaluateAll((els) => els.map((e) => e.getAttribute('data-slug')!))
}

/** A song is played with WebAudio; an engine without it hides Play, as the song journey test also allows. */
async function needSound(page: Page) {
  test.skip(
    !(await page.evaluate(
      () => 'AudioContext' in window || 'webkitAudioContext' in window,
    )),
    'no WebAudio in this engine: the player hides Play',
  )
}

async function languagesOf(page: Page) {
  await expect(page.getByTestId('detail')).toBeVisible()
  await expect(page.locator('[data-testid^=lang-]').first()).toBeVisible()
  return page
    .locator('[data-testid^=lang-]')
    .evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-testid')!.slice(5)),
    )
}

const SPEECH: Record<string, string> = {
  en: 'en-US',
  ta: 'ta-IN',
  ml: 'ml-IN',
  hi: 'hi-IN',
  ar: 'ar-SA',
  es: 'es-ES',
  fr: 'fr-FR',
  ja: 'ja-JP',
  zh: 'zh-CN',
}

test.describe('stories are read aloud', () => {
  test('every story, in every language it has, is read page by page to the end', async ({
    page,
  }) => {
    test.setTimeout(900_000)
    await giveVoice(page)
    let read = 0
    for (const slug of await slugs(page, 'stories')) {
      await page.goto(`/en/stories/${slug}`)
      await expect(page.getByTestId('story-reader')).toBeVisible()
      for (const lang of await languagesOf(page)) {
        // each language starts from a fresh page, at the first page of the story
        await page.goto(`/en/stories/${slug}`)
        await page.getByTestId(`lang-${lang}`).click()
        await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        await expect(page.getByTestId('story-text')).toBeVisible()
        // the words of every page, as a child would turn to them
        const pages: string[] = []
        while (await page.getByTestId('story-next').isEnabled()) {
          pages.push((await page.getByTestId('story-text').innerText()).trim())
          await page.getByTestId('story-next').click()
        }
        // a fresh page, in the same language, and read from the first page
        await page.goto(`/en/stories/${slug}`)
        await page.getByTestId(`lang-${lang}`).click()
        await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        await expect(page.getByTestId('story-text')).toBeVisible()
        await page.getByTestId('read-aloud').click()
        await page.getByTestId('story-end').waitFor()
        const spoken = await said(page)
        expect(
          spoken.map((s) => s.text.trim()),
          `${slug} in ${lang}`,
        ).toEqual(pages)
        for (const s of spoken) {
          expect(s.lang).toBe(SPEECH[lang])
          expect(s.voice).toBe(SPEECH[lang])
        }
        read++
      }
    }
    expect(read).toBeGreaterThanOrEqual(8)
  })

  test('Stop ends the reading, and nothing more is said', async ({ page }) => {
    await giveVoice(page, { delay: 600 })
    await page.goto(`/en/stories/${(await slugs(page, 'stories'))[0]}`)
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await said(page)).length).toBe(1)
    await page.getByTestId('read-stop').click()
    await expect(page.getByTestId('read-aloud')).toBeVisible()
    await page.waitForTimeout(1500)
    expect(await said(page)).toHaveLength(1)
    await expect(page.getByTestId('story-text')).toBeVisible()
  })

  test('turning a page by hand stops the reading', async ({ page }) => {
    await giveVoice(page, { delay: 600 })
    await page.goto(`/en/stories/${(await slugs(page, 'stories'))[0]}`)
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await said(page)).length).toBe(1)
    await page.getByTestId('story-next').click()
    await page.waitForTimeout(1500)
    expect(await said(page)).toHaveLength(1)
  })

  test('leaving the story stops the reading', async ({ page }) => {
    await giveVoice(page, { delay: 5000 })
    await page.goto(`/en/stories/${(await slugs(page, 'stories'))[0]}`)
    await page.getByTestId('read-aloud').click()
    await expect.poll(async () => (await said(page)).length).toBe(1)
    await page.locator('.wv-crumb').click()
    await expect(page.getByTestId('result-count')).toBeVisible()
    await page.waitForTimeout(6000)
    expect(await said(page)).toHaveLength(1)
  })

  test('a language the device has no voice for says so, and offers no reading', async ({
    page,
  }) => {
    await giveVoice(page, { voices: ['en-US'] })
    await page.goto('/en/stories')
    await page.getByTestId('filter-content-language').selectOption('ta')
    await page.getByTestId('content-card').first().click()
    await expect(page.getByTestId('no-voice')).toBeVisible()
    await expect(page.getByTestId('read-aloud')).toHaveCount(0)
    expect(await said(page)).toHaveLength(0)
    // the same story in a language it has a voice for is read
    await page.getByTestId('lang-en').click()
    await expect(page.getByTestId('read-aloud')).toBeVisible()
    await expect(page.getByTestId('no-voice')).toHaveCount(0)
  })
})

test.describe('songs are sung', () => {
  test('every song, in every language it has, says each line in order, in time with the tune', async ({
    page,
  }) => {
    test.setTimeout(900_000)
    await giveVoice(page)
    let sung = 0
    await page.goto('/en/songs')
    await needSound(page)
    for (const slug of await slugs(page, 'songs')) {
      await page.goto(`/en/songs/${slug}`)
      await expect(page.getByTestId('song-player')).toBeVisible()
      for (const lang of await languagesOf(page)) {
        await page.getByTestId(`lang-${lang}`).click()
        await expect(page.getByTestId(`lang-${lang}`)).toHaveAttribute(
          'aria-pressed',
          'true',
        )
        const lines = (
          await page.getByTestId('lyrics').locator('li').allInnerTexts()
        ).map((l) => l.trim())
        expect(lines.length, `${slug} in ${lang} has words`).toBeGreaterThan(0)
        await page.evaluate(() => {
          window.__said = []
          window.__notes = 0
        })
        await page.getByTestId('song-play').click()
        // the tune is played, and the line that is being sung is the one lit
        await expect(
          page.locator('[data-testid=lyrics] li[aria-current=true]'),
        ).toHaveCount(1)
        await expect(page.getByTestId('song-play')).toBeVisible({
          timeout: 90_000,
        })
        const spoken = await said(page)
        expect(
          spoken.map((s) => s.text.trim()),
          `${slug} in ${lang}`,
        ).toEqual(lines)
        expect(await page.evaluate(() => window.__notes)).toBeGreaterThan(0)
        for (const s of spoken) {
          expect(s.lang).toBe(SPEECH[lang])
          expect(s.voice).toBe(SPEECH[lang])
        }
        // sung with the tune, a line after a line, not all at once: a line starts when the one before it has been
        // sung, so the gap is the length of that line in the tune. The notes are timed by the audio clock and the
        // lines by the page's timers, which drift apart on a busy machine, so a gap may be a good deal shorter or
        // longer than the tune says; it may not be near nothing, which is what all at once would be.
        const tune = (
          items as {
            slug: string
            tr: Record<string, { melody?: Parameters<typeof planSinging>[0] }>
          }[]
        ).find((x) => x.slug === slug)?.tr[lang]?.melody
        expect(tune, `${slug} in ${lang} has a tune`).toBeTruthy()
        const plan = planSinging(tune!, lines, SPEECH[lang]!)
        for (let i = 1; i < spoken.length; i++)
          expect(
            spoken[i]!.at - spoken[i - 1]!.at,
            `${slug} line ${i + 1} follows line ${i}`,
          ).toBeGreaterThan(plan[i - 1]!.seconds * 1000 * 0.5)
        sung++
      }
    }
    expect(sung).toBeGreaterThanOrEqual(7)
  })

  test('Stop ends the tune and the words', async ({ page }) => {
    await giveVoice(page)
    await page.goto(`/en/songs/${(await slugs(page, 'songs'))[0]}`)
    await needSound(page)
    await page.getByTestId('song-play').click()
    await expect.poll(async () => (await said(page)).length).toBeGreaterThan(0)
    await page.getByTestId('song-stop').click()
    const count = (await said(page)).length
    await page.waitForTimeout(2500)
    expect(await said(page)).toHaveLength(count)
    await expect(page.getByTestId('song-play')).toBeVisible()
  })

  test('where there is no voice for the language, the tune plays and the page says it will be only the tune', async ({
    page,
  }) => {
    await giveVoice(page, { voices: ['en-US'] })
    await page.goto('/en/songs')
    await needSound(page)
    let other: string | undefined
    for (const slug of await slugs(page, 'songs')) {
      await page.goto(`/en/songs/${slug}`)
      other = (await languagesOf(page)).find((l) => l !== 'en')
      if (other) break
    }
    expect(other, 'a song with words in a second language').toBeTruthy()
    await page.getByTestId(`lang-${other}`).click()
    await expect(page.getByTestId('song-player')).toBeVisible()
    await expect(page.getByTestId('no-voice')).toBeVisible()
    await page.getByTestId('song-play').click()
    await expect(page.getByTestId('song-stop')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => window.__notes))
      .toBeGreaterThan(0)
    expect(await said(page)).toHaveLength(0)
    await page.getByTestId('song-stop').click()
  })
})
