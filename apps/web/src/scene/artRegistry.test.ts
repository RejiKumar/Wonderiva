import { describe, expect, it } from 'vitest'
import manifest from '../../../../content/scene.manifest.json'
import { getSceneArt } from './artRegistry'

describe('artRegistry', () => {
  it('resolves raw SVG markup for every art file the manifest references', () => {
    for (const object of manifest.objects) {
      const raw = getSceneArt(object.art)
      expect(raw, `${object.id} → ${object.art}`).toBeTruthy()
      expect(raw).toContain('<svg')
    }
  })

  it('returns undefined for unknown art files', () => {
    expect(getSceneArt('missing.svg')).toBeUndefined()
  })
})
