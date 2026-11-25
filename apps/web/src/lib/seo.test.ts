import { beforeEach, describe, expect, it } from 'vitest'
import { applySeo } from './seo'
import { countryName, flagEmoji, itemPath, sectionForType } from './sections'

beforeEach(() => {
  document.head.innerHTML = ''
})

describe('SEO (SEO-1, I18N-7)', () => {
  it('sets title, description, canonical, robots and 9 hreflang + x-default', () => {
    applySeo(
      { title: 'Stories', description: 'D', path: '/stories', ui: 'ta' },
      'https://example.test',
    )
    expect(document.title).toBe('Stories · WONDERIVA')
    expect(
      document.head
        .querySelector('meta[name=description]')
        ?.getAttribute('content'),
    ).toBe('D')
    expect(
      document.head.querySelector('link[rel=canonical]')?.getAttribute('href'),
    ).toBe('https://example.test/ta/stories')
    expect(
      document.head.querySelector('meta[name=robots]')?.getAttribute('content'),
    ).toBe('index,follow')
    const alts = [...document.head.querySelectorAll('link[rel=alternate]')]
    expect(alts).toHaveLength(10)
    expect(
      alts
        .find((a) => a.getAttribute('hreflang') === 'x-default')
        ?.getAttribute('href'),
    ).toBe('https://example.test/en/stories')
    expect(
      alts
        .find((a) => a.getAttribute('hreflang') === 'ar')
        ?.getAttribute('href'),
    ).toBe('https://example.test/ar/stories')
  })
  it('does not accumulate tags across navigations and supports noindex + JSON-LD', () => {
    applySeo(
      { title: 'A', path: '/a', ui: 'en', jsonLd: { '@type': 'CreativeWork' } },
      'https://x.test',
    )
    applySeo(
      { title: 'B', path: '/b', ui: 'en', noindex: true },
      'https://x.test',
    )
    expect(document.head.querySelectorAll('link[rel=alternate]')).toHaveLength(
      10,
    )
    expect(document.head.querySelectorAll('link[rel=canonical]')).toHaveLength(
      1,
    )
    expect(
      document.head.querySelector('meta[name=robots]')?.getAttribute('content'),
    ).toBe('noindex')
    expect(
      document.head.querySelector('script[type="application/ld+json"]'),
    ).toBeNull()
  })
})

describe('sections helpers', () => {
  it('maps content types to routes', () => {
    expect(sectionForType('discovery')?.path).toBe('explore')
    expect(itemPath('ta', 'song', 'x')).toBe('/ta/songs/x')
    expect(itemPath('en', 'memory', 'y')).toBe('/en/memories/y')
  })
  it('renders flags and localized country names', () => {
    expect(flagEmoji('IN')).toBe('🇮🇳')
    expect(countryName('JP', 'en', 'Japan')).toBe('Japan')
    expect(countryName('JP', 'ja', 'Japan')).toBe('日本')
    expect(countryName('EG', 'ar', 'Egypt')).toMatch(/مصر/)
  })
})
