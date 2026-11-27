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
