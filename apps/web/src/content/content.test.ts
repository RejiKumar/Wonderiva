import { describe, expect, it } from 'vitest'
import { item } from '../test/fakeRepo'
import {
  TRANSITIONS,
  validateMedia,
  validateNewItem,
  validateTranslation,
} from './admin'
import { availableLanguages, chain, localize } from './localize'
import type { ContentItem } from './types'

const tr = (
  language: string,
  title: string,
  status: 'draft' | 'review' | 'complete' = 'complete',
) => ({ language, title, description: '', body: null, status })
const multi: ContentItem = item({
  slug: 'm',
  originalLanguage: 'ta',
  translations: [
    tr('ta', 'தமிழ்'),
    tr('en', 'English'),
    tr('ml', 'മലയാളം', 'draft'),
  ],
})

describe('translation fallback (I18N-5)', () => {
  it('builds the chain requested → base → en → original without duplicates', () => {
    expect(chain(['pt-BR'], 'ta')).toEqual(['pt-BR', 'pt', 'en', 'ta'])
    expect(chain(['en'], 'en')).toEqual(['en'])
  })
  it('uses the first preference when available and reports no fallback', () => {
    const l = localize(multi, ['ta', 'en'])
    expect(l.title).toBe('தமிழ்')
    expect(l.isFallback).toBe(false)
  })
  it('content-language preference wins over interface language', () => {
    expect(localize(multi, ['ta', 'ml']).language).toBe('ta')
    expect(localize(multi, ['en', 'ta']).language).toBe('en')
  })
  it('ignores draft translations (not public) and falls back to English', () => {
    const l = localize(multi, ['ml'])
    expect(l.language).toBe('en')
    expect(l.isFallback).toBe(true)
  })
  it('falls back to the original language when English is missing', () => {
    const only = item({
      slug: 'o',
      originalLanguage: 'ja',
      translations: [tr('ja', '日本')],
    })
    expect(localize(only, ['fr'])).toMatchObject({
      language: 'ja',
      isFallback: true,
    })
  })
  it('never throws on an item with no translations', () => {
    const none = item({ slug: 'none', translations: [] })
    expect(localize(none, ['en']).title).toBe('none')
  })
  it('tracks availability independently of the interface (I18N-6)', () => {
    expect(availableLanguages(multi)).toEqual(['ta', 'en'])
  })
})

describe('CMS validation (CMS-4, SEC-4)', () => {
  const base = {
    slug: 'ok-slug',
    contentType: 'story' as const,
    originalLanguage: 'en',
    ageMin: 3,
    ageMax: 8,
    thumbnailUrl: '/t.svg',
    categorySlug: null,
    countryCode: null,
  }
  it('accepts a valid item', () => expect(validateNewItem(base)).toEqual({}))
  it.each(['Bad Slug', 'a_b', '', '-x', 'x-', 'ü'])('rejects slug %j', (slug) =>
    expect(validateNewItem({ ...base, slug })).toHaveProperty('slug'),
  )
  it('rejects bad age ranges', () => {
    expect(validateNewItem({ ...base, ageMin: 9, ageMax: 3 })).toHaveProperty(
      'age',
    )
    expect(validateNewItem({ ...base, ageMax: 19 })).toHaveProperty('age')
    expect(validateNewItem({ ...base, ageMin: 1.5 })).toHaveProperty('age')
  })
  it('allows only http(s) or site-relative URLs', () => {
    expect(
      validateNewItem({ ...base, thumbnailUrl: 'javascript:alert(1)' }),
    ).toHaveProperty('thumbnailUrl')
    expect(validateMedia({ url: 'https://cdn.example/a.mp3' })).toEqual({})
    expect(validateMedia({ url: '/audio/a.mp3' })).toEqual({})
    expect(validateMedia({ url: 'data:text/html,x' })).toHaveProperty('url')
  })
  it('validates translation titles and description length', () => {
    expect(
      validateTranslation({ title: '  ', description: '' }),
    ).toHaveProperty('title')
    expect(
      validateTranslation({ title: 'x'.repeat(201), description: '' }),
    ).toHaveProperty('title')
    expect(
      validateTranslation({ title: 'ok', description: 'x'.repeat(2001) }),
    ).toHaveProperty('description')
    expect(validateTranslation({ title: 'ok', description: '' })).toEqual({})
  })
  it('workflow never allows draft → published directly', () => {
    expect(TRANSITIONS.draft).not.toContain('published')
    expect(TRANSITIONS.review).toContain('published')
    expect(TRANSITIONS.archived).toEqual(['draft'])
  })
})
