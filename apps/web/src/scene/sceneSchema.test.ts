import { describe, expect, it } from 'vitest'
import manifest from '../../../../content/scene.manifest.json'
import { sceneManifestSchema } from './sceneSchema'

describe('sceneSchema', () => {
  it('validates the shipped manifest with all three objects', () => {
    const parsed = sceneManifestSchema.safeParse(manifest)
    expect(parsed.success).toBe(true)
    if (!parsed.success)
      throw new Error(JSON.stringify(parsed.error.issues, null, 2))
    expect(parsed.data.objects.map((o) => o.id)).toEqual([
      'tree',
      'kolam',
      'pond',
    ])
    expect(parsed.data.objects.every((o) => o.target === null)).toBe(true)
  })

  it('rejects a manifest with a bad entry', () => {
    const bad = {
      version: 1,
      objects: [
        {
          id: 'broken',
          labelKey: 'scene.broken.label',
          animation: 'leaf-fall',
          art: 'broken.svg',
          position: { x: 0, y: 0 },
          size: { w: 10, h: 10 },
          target: null,
        },
      ],
    }
    const parsed = sceneManifestSchema.safeParse(bad)
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.includes('noteKey'))).toBe(
        true,
      )
    }
  })

  it('rejects an unknown version and a non-positive size', () => {
    expect(
      sceneManifestSchema.safeParse({ version: 2, objects: [] }).success,
    ).toBe(false)
    const base = (manifest.objects[0] ?? {}) as Record<string, unknown>
    const badSize = {
      version: 1,
      objects: [{ ...base, size: { w: 0, h: -1 } }],
    }
    expect(sceneManifestSchema.safeParse(badSize).success).toBe(false)
  })
})
