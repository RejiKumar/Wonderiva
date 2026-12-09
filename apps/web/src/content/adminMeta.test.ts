import { describe, expect, it } from 'vitest'
import { isThumbnailUrl, validateMeta, validateNewItem } from './admin'

// CMS-1 / CMS-4: age range and thumbnail rules, shared by the create form and the details form.
const ok = { ageMin: 3, ageMax: 8, thumbnailUrl: '/thumbs/a.svg' }

describe('age range', () => {
  it('accepts whole ages from 0 to 18, with the minimum not above the maximum', () => {
    expect(validateMeta(ok)).toEqual({})
    expect(validateMeta({ ...ok, ageMin: 0, ageMax: 0 })).toEqual({})
    expect(validateMeta({ ...ok, ageMin: 18, ageMax: 18 })).toEqual({})
    expect(validateMeta({ ...ok, ageMin: 5, ageMax: 5 })).toEqual({})
  })
  it.each([
    [9, 3],
    [-1, 5],
    [3, 19],
    [1.5, 5],
    [3, 8.5],
    [NaN, 5],
    [3, NaN],
  ])('refuses %s to %s', (ageMin, ageMax) => {
    expect(validateMeta({ ...ok, ageMin, ageMax })).toHaveProperty('age')
  })
})

describe('thumbnail address', () => {
  it.each([
    '/thumbs/a.svg',
    '/thumbs/deep/path/a.PNG',
    '/a.jpg',
    '/a.jpeg',
    '/a.webp',
    'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/media/t/a.png',
  ])('accepts %s', (url) => expect(isThumbnailUrl(url)).toBe(true))

  it.each([
    '',
    'thumbs/a.svg',
    '//other.example/a.png',
    'http://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/media/a.png',
    'https://other.example/a.png',
    'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/other/a.png',
    'https://abcdefghijklmnopqrst.supabase.co.evil.example/storage/v1/object/public/media/a.png',
    'javascript:alert(1).png',
    'data:image/png;base64,AAAA',
    '/thumbs/a.txt',
    '/thumbs/a.png?x=1',
    '/thumbs/a b.png',
    '/thumbs/a.svg#x',
    // D-067 (owner decision 2026-12-09): the media bucket refuses SVG, so a bucket address ending in .svg can never load
    'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/media/t/a.svg',
    'https://abcdefghijklmnopqrst.supabase.co/storage/v1/object/public/media/t/A.SVG',
  ])('refuses %j', (url) => expect(isThumbnailUrl(url)).toBe(false))

  it('an empty thumbnail is allowed only while the item is not published', () => {
    expect(validateMeta({ ...ok, thumbnailUrl: '' })).toEqual({})
    expect(validateMeta({ ...ok, thumbnailUrl: '   ' })).toEqual({})
    expect(
      validateMeta({ ...ok, thumbnailUrl: '' }, { thumbnailRequired: true }),
    ).toHaveProperty('thumbnailUrl')
  })
  it('the create form uses the same rules', () => {
    const base = {
      slug: 'ok-slug',
      contentType: 'story' as const,
      originalLanguage: 'en',
      categorySlug: null,
      countryCode: null,
      ...ok,
    }
    expect(validateNewItem(base)).toEqual({})
    expect(
      validateNewItem({ ...base, thumbnailUrl: 'https://other.example/a.png' }),
    ).toHaveProperty('thumbnailUrl')
    expect(validateNewItem({ ...base, ageMin: 9, ageMax: 3 })).toHaveProperty(
      'age',
    )
  })
})
