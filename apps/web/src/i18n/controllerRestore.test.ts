import { describe, expect, it } from 'vitest'
import { createLanguageController } from './controller'

// I18N-9 A-4, A-8: putting a saved language back is not a new choice. It must neither cancel a newer
// download nor erase its failure.
function harness() {
  const loaded = new Set(['en', 'es'])
  const waiting = new Map<string, { ok: () => void; fail: () => void }>()
  const shown: string[] = []
  const controller = createLanguageController(
    {
      isLoaded: (c) => loaded.has(c),
      load: (code) =>
        new Promise<unknown>((resolve, reject) => {
          waiting.set(code, {
            ok: () => resolve({}),
            fail: () => reject(new Error('x')),
          })
        }),
      add: (c) => loaded.add(c),
      show: (c) => shown.push(c),
    },
    'en',
  )
  const settle = async (code: string, how: 'ok' | 'fail') => {
    waiting.get(code)![how]()
    waiting.delete(code)
    await new Promise((done) => setTimeout(done, 0))
  }
  const state = () => controller.getState()
  return { controller, shown, settle, state }
}

describe('restoring a fallback language', () => {
  it('leaves a newer download running', async () => {
    const h = harness()
    const choice = h.controller.request('ml')
    await h.controller.restore('es')
    expect(h.state()).toEqual({
      requested: 'ml',
      shown: 'es',
      status: 'loading',
    })
    expect(choice.isLatest()).toBe(true)
    await h.settle('ml', 'ok')
    await expect(choice.done).resolves.toBe('applied')
    expect(h.shown).toEqual(['es', 'ml'])
  })

  it('keeps the failure of the latest request', async () => {
    const h = harness()
    h.controller.request('ml')
    await h.settle('ml', 'fail')
    await h.controller.restore('es')
    expect(h.state()).toEqual({
      requested: 'ml',
      shown: 'es',
      status: 'failed',
    })
  })

  it('when nothing is outstanding, becomes the language in use', async () => {
    const h = harness()
    h.controller.request('es')
    h.controller.request('en')
    await h.controller.restore('es')
    expect(h.state()).toEqual({ requested: 'es', shown: 'es', status: 'idle' })
    // asking for the earlier language again is a new request, not a repeat
    await h.controller.request('en').done
    expect(h.state().shown).toBe('en')
  })

  it('resolves the failure when it is the language that failed', async () => {
    const h = harness()
    h.controller.request('ml')
    await h.settle('ml', 'fail')
    const restoring = h.controller.restore('ml')
    await h.settle('ml', 'ok')
    await expect(restoring).resolves.toBe('applied')
    expect(h.state()).toEqual({ requested: 'ml', shown: 'ml', status: 'idle' })
  })

  it.each(['ok', 'fail'] as const)(
    'a slow fallback never overrides a newer choice that has appeared (%s)',
    async (how) => {
      const h = harness()
      const restoring = h.controller.restore('ta')
      h.controller.request('ml')
      await h.settle('ml', 'ok')
      await h.settle('ta', how)
      await expect(restoring).resolves.toBe('superseded')
      expect(h.state()).toEqual({
        requested: 'ml',
        shown: 'ml',
        status: 'idle',
      })
    },
  )

  it('a slow fallback keeps the failure that happened meanwhile', async () => {
    const h = harness()
    h.controller.request('ml')
    const restoring = h.controller.restore('ta')
    await h.settle('ml', 'fail')
    await h.settle('ta', 'ok')
    await expect(restoring).resolves.toBe('applied')
    expect(h.state()).toEqual({
      requested: 'ml',
      shown: 'ta',
      status: 'failed',
    })
  })

  it('only the latest of two fallbacks applies', async () => {
    const h = harness()
    const older = h.controller.restore('ta')
    await h.controller.restore('es')
    await h.settle('ta', 'ok')
    await expect(older).resolves.toBe('superseded')
    expect(h.state().shown).toBe('es')
  })

  it('a fallback that cannot be loaded is reported when nothing newer is outstanding', async () => {
    const h = harness()
    const restoring = h.controller.restore('ta')
    await h.settle('ta', 'fail')
    await expect(restoring).resolves.toBe('failed')
    expect(h.state()).toEqual({
      requested: 'ta',
      shown: 'en',
      status: 'failed',
    })
  })

  it.each(['pending', 'failed'] as const)(
    'a fallback that cannot be loaded never replaces a %s choice',
    async (choice) => {
      const h = harness()
      h.controller.request('ml')
      const restoring = h.controller.restore('ta')
      if (choice === 'failed') await h.settle('ml', 'fail')
      await h.settle('ta', 'fail')
      await expect(restoring).resolves.toBe('failed')
      expect(h.state()).toEqual({
        requested: 'ml',
        shown: 'en',
        status: choice === 'failed' ? 'failed' : 'loading',
      })
    },
  )
})
