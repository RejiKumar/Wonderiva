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

  it('rejects a language it has no bundle for', async () => {
    const source = createBundleSource({}, {}, vi.fn())
    await expect(source.load('xx')).rejects.toThrow()
  })
})
