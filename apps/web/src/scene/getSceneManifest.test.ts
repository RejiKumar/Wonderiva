import { afterEach, describe, expect, it, vi } from 'vitest'
import rawManifest from '../../../../content/scene.manifest.json'
import { getSceneManifest } from './getSceneManifest'

function badManifest() {
  const clone = JSON.parse(JSON.stringify(rawManifest)) as typeof rawManifest
  const first = clone.objects[0]
  if (first) delete (first as Record<string, unknown>).noteKey
  return clone
}

describe('getSceneManifest', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns the three shipped objects on default access', () => {
    expect(
      getSceneManifest({ raw: rawManifest, isDev: false }).map((o) => o.id),
    ).toEqual(['tree', 'kolam', 'pond'])
  })

  it('fails loudly in development, naming the entry and field', () => {
    expect(() =>
      getSceneManifest({ raw: badManifest(), isDev: true }),
    ).toThrowError(/"tree".*noteKey|noteKey.*"tree"/)
  })

  it('drops only the bad entries in production and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const result = getSceneManifest({ raw: badManifest(), isDev: false })
    expect(result.map((o) => o.id)).toEqual(['kolam', 'pond'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain('noteKey')
  })

  it('returns an empty list when the source is missing', () => {
    expect(getSceneManifest({ raw: undefined, isDev: false })).toEqual([])
    expect(getSceneManifest({ raw: null, isDev: true })).toEqual([])
  })

  it('returns an empty list in production when nothing validates', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(
      getSceneManifest({ raw: { version: 2, objects: null }, isDev: false }),
    ).toEqual([])
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
