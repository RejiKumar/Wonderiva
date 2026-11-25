import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  detectLanguage,
  isSupported,
  languageInfo,
} from './languages'

const dir = resolve(__dirname, 'locales')
const load = (code: string) =>
  JSON.parse(readFileSync(resolve(dir, code, 'common.json'), 'utf8')) as Record<
    string,
    unknown
  >

function flatten(
  o: Record<string, unknown>,
  prefix = '',
): Record<string, string> {
  return Object.entries(o).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k
    return typeof v === 'object' && v !== null
      ? { ...acc, ...flatten(v as Record<string, unknown>, key) }
      : { ...acc, [key]: String(v) }
  }, {})
}

/** Namespaces that must exist in EVERY language. Legacy grown-up account and staff CMS fall back to English (documented limitation). */
const REQUIRED = [
  'app',
  'nav',
  'common',
  'type',
  'home',
  'section',
  'cat',
  'filters',
  'detail',
  'story',
  'song',
  'game',
  'explore',
  'create',
  'search',
  'parents',
  'external',
  'footer',
  'notFound',
  'parentArea',
  'auth',
  'account',
]
const en = flatten(load('en'))
const placeholders = (s: string) =>
  [...s.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort()

describe('language registry (I18N-1, I18N-3, I18N-4)', () => {
  it('has the nine launch languages and one locale folder each', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual([
      'en',
      'ta',
      'ml',
      'hi',
      'ar',
      'es',
      'fr',
      'ja',
      'zh',
    ])
    const folders = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
    for (const l of LANGUAGES) expect(folders).toContain(l.code)
  })
  it('marks only Arabic as RTL', () => {
    expect(LANGUAGES.filter((l) => l.dir === 'rtl').map((l) => l.code)).toEqual(
      ['ar'],
    )
    expect(languageInfo('ar').dir).toBe('rtl')
  })
  it('defines a font stack and speech tag for every language', () => {
    for (const l of LANGUAGES) {
      expect(l.font.length).toBeGreaterThan(5)
      expect(l.speech).toMatch(/^[a-z]{2}-[A-Z]{2}$/)
    }
    expect(languageInfo('ta').font).toMatch(/Tamil/)
    expect(languageInfo('ml').font).toMatch(/Malayalam/)
    expect(languageInfo('hi').font).toMatch(/Devanagari/)
    expect(languageInfo('ar').font).toMatch(/Arabic|Naskh/)
    expect(languageInfo('ja').font).toMatch(/JP|Gothic|Hiragino/)
    expect(languageInfo('zh').font).toMatch(/SC|PingFang|YaHei/)
  })
  it('detects the closest supported language and falls back to English', () => {
    expect(detectLanguage(['ta-IN', 'en'])).toBe('ta')
    expect(detectLanguage(['xx', 'fr-CA'])).toBe('fr')
    expect(detectLanguage(['xx'])).toBe(DEFAULT_LANGUAGE)
    expect(detectLanguage([])).toBe(DEFAULT_LANGUAGE)
    expect(isSupported('de')).toBe(false)
    expect(isSupported(undefined)).toBe(false)
  })
})

describe.each(LANGUAGES.filter((l) => l.code !== 'en').map((l) => l.code))(
  'locale %s',
  (code) => {
    const flat = flatten(load(code))
    const LEGACY = ['nav.parentArea', 'nav.backToChild', 'common.unconfigured']
    const required = Object.keys(en).filter(
      (k) => REQUIRED.includes(k.split('.')[0]!) && !LEGACY.includes(k),
    )
    it('translates every required key', () => {
      expect(required.filter((k) => !(k in flat))).toEqual([])
    })
    it('has no empty values and no stray keys', () => {
      expect(Object.entries(flat).filter(([, v]) => !v.trim())).toEqual([])
      expect(Object.keys(flat).filter((k) => !(k in en))).toEqual([])
    })
    it('keeps interpolation placeholders identical to English', () => {
      const bad = required.filter(
        (k) =>
          k in flat &&
          placeholders(flat[k]!).join() !== placeholders(en[k]!).join(),
      )
      expect(bad).toEqual([])
    })
    it('keeps the brand name unchanged', () => {
      expect(flat['app.title']).toBe('WONDERIVA')
    })
  },
)
