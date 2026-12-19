import type { AdminRepository } from '../content/admin'
import type {
  ContentItem,
  ContentQuery,
  ContentRepository,
} from '../content/types'
import type { DataValue } from '../state/DataContext'

/** In-memory repository for COMPONENT tests only (never imported by production code). */
export function item(
  over: Partial<ContentItem> & { slug: string },
): ContentItem {
  return {
    id: over.slug,
    contentType: 'story',
    categorySlug: 'fairy-tales',
    originalLanguage: 'en',
    countryCode: null,
    cultureSlug: null,
    ageMin: 3,
    ageMax: 8,
    durationSec: 120,
    thumbnailUrl: '/thumbs/x.svg',
    gameKind: null,
    status: 'published',
    featured: false,
    isSample: true,
    access: 'free',
    publishedAt: '2026-01-01',
    translations: [
      {
        language: 'en',
        title: `Title ${over.slug}`,
        description: 'Desc',
        body: { pages: [{ text: 'Page one' }, { text: 'Page two' }] },
        status: 'complete',
      },
    ],
    media: [],
    topics: [],
    ...over,
  }
}

export function fakeRepo(
  items: ContentItem[],
  opts: { fail?: boolean } = {},
): ContentRepository {
  const list = async (q: ContentQuery) => {
    if (opts.fail) throw new Error('boom')
    return items.filter(
      (i) =>
        (!q.types?.length || q.types.includes(i.contentType)) &&
        (!q.contentLang ||
          i.translations.some(
            (t) => t.language === q.contentLang && t.status === 'complete',
          )) &&
        (!q.country || i.countryCode === q.country) &&
        (!q.category || i.categorySlug === q.category) &&
        (!q.q ||
          i.translations.some((t) =>
            t.title.toLowerCase().includes(q.q!.toLowerCase()),
          )),
    )
  }
  return {
    list,
    get: async (slug) => items.find((i) => i.slug === slug) ?? null,
    related: async (it) => items.filter((i) => i.id !== it.id).slice(0, 4),
    countries: async () => [{ code: 'IN', name: 'India', region: 'asia' }],
    categories: async () => [
      { slug: 'fairy-tales', contentType: 'story', name: 'Fairy tales' },
    ],
    contentLanguages: async () => [
      ...new Set(items.flatMap((i) => i.translations.map((t) => t.language))),
    ],
  }
}

export const dataValue = (
  items: ContentItem[],
  opts?: { fail?: boolean },
): DataValue => ({
  source: 'local',
  repo: fakeRepo(items, opts),
  admin: null as AdminRepository | null,
})
