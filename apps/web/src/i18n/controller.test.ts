import { describe, expect, it, vi } from 'vitest'
import { createLanguageController } from './controller'

// I18N-9 A-1, A-2, A-4: the ordering rules on their own, where even English can be made to arrive late.
function harness(builtIn: string[] = []) {
  const loaded = new Set(builtIn)
  const waiting = new Map<string, { ok: () => void; fail: () => void }>()
  const shown: string[] = []
  const load = vi.fn(
    (code: string) =>
      new Promise<unknown>((resolve, reject) => {
        waiting.set(code, {
          ok: () => resolve({}),
          fail: () => reject(new Error('x')),
        })
      }),
  )
  const controller = createLanguageController(
    {
      isLoaded: (c) => loaded.has(c),
      load,
      add: (c) => loaded.add(c),
      show: (c) => shown.push(c),
    },
    'xx',
  )
  const settle = async (code: string, how: 'ok' | 'fail') => {
    waiting.get(code)![how]()
    waiting.delete(code)
    await new Promise((done) => setTimeout(done, 0))
  }
  return { controller, load, shown, settle }
}

describe('language controller', () => {
  it('shows only the newer request when the older one arrives last', async () => {
    const h = harness()
    const first = h.controller.request('en')
    const second = h.controller.request('ml')
    await h.settle('ml', 'ok')
    await h.settle('en', 'ok') // English arriving last
    await expect(second.done).resolves.toBe('applied')
    await expect(first.done).resolves.toBe('superseded')
    expect(h.shown).toEqual(['ml'])
    expect(h.controller.getState()).toEqual({
      requested: 'ml',
      shown: 'ml',
      status: 'idle',
    })
  })

  it('does not show an older request that arrives first', async () => {
    const h = harness()
    h.controller.request('ml')
    h.controller.request('ta')
    await h.settle('ml', 'ok')
    expect(h.shown).toEqual([])
    expect(h.controller.getState()).toEqual({
      requested: 'ta',
      shown: 'xx',
      status: 'loading',
    })
    await h.settle('ta', 'ok')
    expect(h.shown).toEqual(['ta'])
  })

  it('keeps the shown language when the newest request fails, and tries again on request', async () => {
    const h = harness(['en'])
    h.controller.request('en')
    const failed = h.controller.request('ml')
    await h.settle('ml', 'fail')
    await expect(failed.done).resolves.toBe('failed')
    expect(h.controller.getState()).toEqual({
      requested: 'ml',
      shown: 'en',
      status: 'failed',
    })
    const retry = h.controller.request('ml')
    await h.settle('ml', 'ok')
    await expect(retry.done).resolves.toBe('applied')
    expect(h.load).toHaveBeenCalledTimes(2)
  })

  it('treats a repeated request as the same request', async () => {
    const h = harness()
    const first = h.controller.request('ml')
    expect(h.controller.request('ml')).toBe(first)
    await h.settle('ml', 'ok')
    expect(h.controller.request('ml')).toBe(first)
    expect(first.isLatest()).toBe(true)
    expect(h.load).toHaveBeenCalledTimes(1)
    expect(h.shown).toEqual(['ml'])
  })

  it('keeps a superseded download, so choosing it later costs nothing', async () => {
    const h = harness(['en'])
    const old = h.controller.request('ml')
    h.controller.request('en')
    expect(old.isLatest()).toBe(false)
    await h.settle('ml', 'ok')
    await expect(h.controller.request('ml').done).resolves.toBe('applied')
    expect(h.load).toHaveBeenCalledTimes(1)
  })

  it('tells subscribers about every change until they leave', async () => {
    const h = harness()
    const listener = vi.fn()
    const leave = h.controller.subscribe(listener)
    h.controller.request('ml')
    await h.settle('ml', 'ok')
    expect(listener).toHaveBeenCalledTimes(2)
    leave()
    h.controller.request('ta')
    expect(listener).toHaveBeenCalledTimes(2)
  })
})

// I18N-9 A-5: a download may never end. Asking for the language anew must be able to get round it.
describe('a download that has not ended', () => {
  /** Every attempt stays pending until ended by its number. */
  function attempts() {
    const loaded = new Set(['en'])
    const made: Array<{ ok: () => void; fail: () => void }> = []
    const shown: string[] = []
    const controller = createLanguageController(
      {
        isLoaded: (c) => loaded.has(c),
        load: () =>
          new Promise<unknown>((resolve, reject) =>
            made.push({
              ok: () => resolve({}),
              fail: () => reject(new Error('x')),
            }),
          ),
        add: (c) => loaded.add(c),
        show: (c) => shown.push(c),
      },
      'en',
    )
    const end = async (index: number, how: 'ok' | 'fail') => {
      made[index]![how]()
      await new Promise((done) => setTimeout(done, 0))
    }
    const state = () => controller.getState()
    return { controller, made, shown, end, state }
  }
  /** ml asked, given up for en, asked again: two attempts. */
  function askedAgain() {
    const h = attempts()
    h.controller.request('ml')
    h.controller.request('en')
    const again = h.controller.request('ml')
    expect(h.made).toHaveLength(2)
    return { ...h, again }
  }

  it.each([0, 1])('is served by attempt %i, whichever arrives', async (i) => {
    const h = askedAgain()
    await h.end(i, 'ok')
    await expect(h.again.done).resolves.toBe('applied')
    expect(h.shown).toEqual(['en', 'ml'])
  })

  it('reports the failure of the newest attempt although the earlier one is still pending', async () => {
    const h = askedAgain()
    await h.end(1, 'fail')
    await expect(h.again.done).resolves.toBe('failed')
    expect(h.state()).toEqual({
      requested: 'ml',
      shown: 'en',
      status: 'failed',
    })
    // the earlier one arriving afterwards does not change what was said; asking again then shows it
    await h.end(0, 'ok')
    expect(h.state().status).toBe('failed')
    await expect(h.controller.request('ml').done).resolves.toBe('applied')
    expect(h.made).toHaveLength(2)
  })

  it('ignores the failure of the earlier attempt', async () => {
    const h = askedAgain()
    await h.end(0, 'fail')
    expect(h.state().status).toBe('loading')
    await h.end(1, 'ok')
    await expect(h.again.done).resolves.toBe('applied')
  })

  it('is not started again by the same request repeated, nor by a fallback', async () => {
    const h = attempts()
    h.controller.request('ml')
    h.controller.request('ml')
    void h.controller.restore('ml')
    expect(h.made).toHaveLength(1)
  })
})

// I18N-9 A-7: a request can say that it matters only while its screen does.
describe('a request that is no longer wanted when its download ends', () => {
  it.each(['ok', 'fail'] as const)(
    'changes nothing and reports nothing (%s)',
    async (how) => {
      const h = harness(['en'])
      let wanted = true
      const request = h.controller.request('ml', () => wanted)
      wanted = false
      await h.settle('ml', how)
      await expect(request.done).resolves.toBe('superseded')
      expect(request.isLatest()).toBe(false)
      expect(h.shown).toEqual([])
      expect(h.controller.getState()).toEqual({
        requested: 'xx',
        shown: 'xx',
        status: 'idle',
      })
    },
  )

  it('is applied while it is still wanted', async () => {
    const h = harness(['en'])
    const request = h.controller.request('ml', () => true)
    await h.settle('ml', 'ok')
    await expect(request.done).resolves.toBe('applied')
  })

  it('is applied when someone who simply wants the language has asked for it too', async () => {
    const h = harness(['en'])
    const first = h.controller.request('ml', () => false)
    expect(h.controller.request('ml')).toBe(first)
    await h.settle('ml', 'ok')
    await expect(first.done).resolves.toBe('applied')
    expect(h.shown).toEqual(['ml'])
  })
})
