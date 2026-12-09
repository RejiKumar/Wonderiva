import { act, waitFor } from '@testing-library/react'
import { expect, vi } from 'vitest'
import i18n, { loadLanguage } from '../i18n'
import { bundleSource } from '../i18n/bundles'
import { LANGUAGES } from '../i18n/languages'

const downloadable = LANGUAGES.map((l) => l.code).filter((c) => c !== 'en')
const real = new Map<string, unknown>()
const load = bundleSource.load.bind(bundleSource)

/** Read every bundle once, so that a released download completes at a moment the test chooses. */
export async function readRealBundles() {
  for (const code of downloadable) real.set(code, await load(code))
}

interface Waiting {
  succeed: () => void
  fail: () => void
}

/**
 * Replaces the bundle download: each request stays pending until the test says how it ends, so any
 * completion order can be produced without timing.
 */
export function holdBundles() {
  /** The attempts pending for each language, oldest first. */
  const waiting = new Map<string, Waiting[]>()
  const spy = vi.spyOn(bundleSource, 'load').mockImplementation(
    (code) =>
      new Promise((resolve, reject) => {
        waiting.set(code, [
          ...(waiting.get(code) ?? []),
          {
            succeed: () => resolve(real.get(code)),
            fail: () => reject(new Error('Failed to fetch')),
          },
        ])
      }),
  )
  /** Ends every pending attempt, or only the one at `index`. */
  async function end(code: string, how: keyof Waiting, index?: number) {
    await waitFor(() =>
      expect(waiting.has(code), `${code} requested`).toBe(true),
    )
    const attempts = waiting.get(code)!
    const ended =
      index === undefined ? attempts.splice(0) : attempts.splice(index, 1)
    expect(ended.length, `attempt ${index} for ${code}`).toBeGreaterThan(0)
    if (!attempts.length) waiting.delete(code)
    // the macrotask lets every continuation of the finished download run
    await act(async () => {
      for (const attempt of ended) attempt[how]()
      await new Promise((done) => setTimeout(done, 0))
    })
  }
  return {
    spy,
    pending: () => [...waiting.keys()],
    arrive: (code: string, index?: number) => end(code, 'succeed', index),
    fail: (code: string, index?: number) => end(code, 'fail', index),
    /** Ends the download at this very moment, inside the caller's own task. */
    release(code: string) {
      const attempts = waiting.get(code)
      expect(attempts, `${code} requested`).toBeDefined()
      waiting.delete(code)
      for (const attempt of attempts!) attempt.succeed()
    },
    /** Leaves nothing in flight for the next test. */
    async drain() {
      for (const code of [...waiting.keys()]) await end(code, 'fail')
    },
  }
}

/** Back to a freshly started app: only English in memory, English shown. */
export async function resetLanguage() {
  await act(() => loadLanguage('en'))
  for (const code of downloadable) i18n.removeResourceBundle(code, 'common')
  window.localStorage.clear()
}
