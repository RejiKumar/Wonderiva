import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import manifest from '../../../../content/scene.manifest.json'
import i18n from './index'
import enCommon from './locales/en/common.json'
import enScene from './locales/en/scene.json'
import taScene from './locales/ta/scene.json'

const root = join(process.cwd(), 'src')

function resolvesToString(obj: unknown, key: string): boolean {
  const path = key.includes('.') ? key.slice(key.indexOf('.') + 1) : key
  const value = path
    .split('.')
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === 'object'
          ? (acc as Record<string, unknown>)[part]
          : undefined,
      obj,
    )
  return typeof value === 'string' && value.length > 0
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    const isSource =
      /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)
    return isSource ? [full] : []
  })
}

const copyKeys = manifest.objects.flatMap((o) => [o.labelKey, o.noteKey])

describe('scene locales', () => {
  it('resolves every manifest label and note key in en and ta', () => {
    for (const key of copyKeys) {
      expect(resolvesToString(enScene, key), `en ${key}`).toBe(true)
      expect(resolvesToString(taScene, key), `ta ${key}`).toBe(true)
    }
  })

  it('registers the scene namespace and serves copy through i18next', () => {
    expect(i18n.hasResourceBundle('en', 'scene')).toBe(true)
    expect(i18n.hasResourceBundle('ta', 'scene')).toBe(true)
    expect(i18n.t('scene:tree.label')).not.toBe('scene:tree.label')
    expect(i18n.t('scene:tree.label')).toBe(enScene.tree.label)
  })

  it('flags ta for review and keeps en clean', () => {
    expect(taScene.needsReview).toBe(true)
    expect('needsReview' in enScene).toBe(false)
  })

  it('keeps every note string out of component source', () => {
    const noteStrings = [
      ...Object.values(enScene).flatMap((v) =>
        v && typeof v === 'object'
          ? [((v as Record<string, unknown>).note ?? '') as string]
          : [],
      ),
      ...Object.values(taScene).flatMap((v) =>
        v && typeof v === 'object'
          ? [((v as Record<string, unknown>).note ?? '') as string]
          : [],
      ),
    ].filter((v) => typeof v === 'string' && v.length > 0)

    const files = [
      ...sourceFiles(join(root, 'components')),
      ...sourceFiles(join(root, 'routes')),
    ]
    for (const note of noteStrings) {
      const leaked = files.filter((f) => readFileSync(f, 'utf8').includes(note))
      expect(
        leaked,
        `note "${note.slice(0, 40)}..." leaked into ${leaked.join(', ')}`,
      ).toEqual([])
    }
    expect(noteStrings.length).toBeGreaterThanOrEqual(6)
  }, 20_000)

  it('shows WONDERIVA as the app title', () => {
    expect(enCommon.app.title).toBe('WONDERIVA')
    expect(i18n.t('app.title')).toBe('WONDERIVA')
  })
})
