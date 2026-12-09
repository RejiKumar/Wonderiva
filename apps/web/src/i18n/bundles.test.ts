import { describe, expect, it, vi } from 'vitest'
import { createBundleSource } from './bundles'

// I18N-9 A-5: some engines remember a failed module import until reload, so a retry fetches the file.
const bundle = { nav: { home: 'x' } }
const answer = (body: unknown, ok = true) =>
  ({ ok, status: ok ? 200 : 404, json: async () => body }) as Response

describe('bundle source', () => {
  it('imports the chunk and fetches nothing when that works', async () => {
    const fetchFile = vi.fn()
    const source = createBundleSource(
      { ml: async () => bundle },
      { ml: '/ml.json' },
      fetchFile,
    )
    await expect(source.load('ml')).resolves.toBe(bundle)
    expect(fetchFile).not.toHaveBeenCalled()
  })

  it('reports a failed import, then fetches the file on the next attempt', async () => {
    const chunk = vi
      .fn()
      .mockRejectedValue(
        new Error('Failed to fetch dynamically imported module'),
      )
    const fetchFile = vi.fn().mockResolvedValue(answer(bundle))
    const source = createBundleSource(
      { ml: chunk },
      { ml: '/ml.json' },
      fetchFile,
    )
    await expect(source.load('ml')).rejects.toThrow()
    await expect(source.load('ml')).resolves.toEqual(bundle)
    expect(chunk).toHaveBeenCalledTimes(1)
    expect(fetchFile).toHaveBeenCalledWith('/ml.json')
  })

  it.each([
    ['a missing file', answer(null, false)],
    ['something that is not a bundle', answer('<!doctype html>')],
    ['an empty object', answer({})],
  ])('rejects %s on retry', async (_name, response) => {
    const source = createBundleSource(
      { ml: () => Promise.reject(new Error('x')) },
      { ml: '/ml.json' },
      vi.fn().mockResolvedValue(response),
    )
    await expect(source.load('ml')).rejects.toThrow()
    await expect(source.load('ml')).rejects.toThrow()
  })

  // I18N-9 A-5: a second import of a module on its way waits for the first, which may never end.
  it('fetches the file while an import of the same bundle has not ended', async () => {
    const chunk = vi.fn(() => new Promise<unknown>(() => undefined))
    const fetchFile = vi.fn(async () => answer(bundle))
    const source = createBundleSource(
      { ml: chunk },
      { ml: '/ml.json' },
      fetchFile,
    )
    void source.load('ml')
    await expect(source.load('ml')).resolves.toEqual(bundle)
    await expect(source.load('ml')).resolves.toEqual(bundle)
    expect(chunk).toHaveBeenCalledTimes(1)
    expect(fetchFile).toHaveBeenCalledTimes(2)
  })

  it('imports again once an import has ended well', async () => {
    const chunk = vi.fn(async () => bundle)
    const fetchFile = vi.fn()
    const source = createBundleSource(
      { ml: chunk },
      { ml: '/ml.json' },
      fetchFile,
    )
    await source.load('ml')
    await source.load('ml')
    expect(chunk).toHaveBeenCalledTimes(2)
    expect(fetchFile).not.toHaveBeenCalled()
  })

  it('does not let a fetch wait for an earlier one through the HTTP cache', async () => {
    const fetched = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(answer(bundle))
    const source = createBundleSource(
      { ml: () => new Promise<unknown>(() => undefined) },
      { ml: '/ml.json' },
    )
    void source.load('ml')
    await source.load('ml')
    expect(fetched).toHaveBeenCalledWith('/ml.json', { cache: 'no-store' })
    fetched.mockRestore()
  })

  it('rejects a language it has no bundle for', async () => {
    const source = createBundleSource({}, {}, vi.fn())
    await expect(source.load('xx')).rejects.toThrow()
  })
})
