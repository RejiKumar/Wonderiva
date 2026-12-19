import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  Category,
  ContentItem,
  ContentQuery,
  ContentRepository,
  ContentType,
  Country,
} from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const ITEM_SELECT = `id,slug,content_type,original_language,country_code,age_min,age_max,duration_sec,thumbnail_url,game_kind,status,featured,is_sample,access,published_at,
  categories(slug), cultures(slug),
  content_translations(language,title,description,body,status),
  media_assets(id,kind,language,url,mime,label), content_topics(topics(slug))`

export function mapItem(r: any): ContentItem {
  return {
    id: r.id,
    slug: r.slug,
    contentType: r.content_type,
    categorySlug: r.categories?.slug ?? null,
    originalLanguage: r.original_language,
    countryCode: r.country_code,
    cultureSlug: r.cultures?.slug ?? null,
    ageMin: r.age_min,
    ageMax: r.age_max,
    durationSec: r.duration_sec,
    thumbnailUrl: r.thumbnail_url,
    gameKind: r.game_kind,
    status: r.status,
    featured: r.featured,
    isSample: r.is_sample,
    access: r.access === 'premium' ? 'premium' : 'free',
    publishedAt: r.published_at,
    translations: (r.content_translations ?? []).map((t: any) => ({
      language: t.language,
      title: t.title,
      description: t.description,
      body: t.body,
      status: t.status,
    })),
    media: (r.media_assets ?? []).map((m: any) => ({
      id: m.id,
      kind: m.kind,
      language: m.language,
      url: m.url,
      mime: m.mime,
      label: m.label,
    })),
    topics: (r.content_topics ?? [])
      .map((x: any) => x.topics?.slug)
      .filter(Boolean),
  }
}

export function createSupabaseRepository(
  client: SupabaseClient,
): ContentRepository {
  async function hydrate(ids: string[]): Promise<ContentItem[]> {
    if (!ids.length) return []
    const { data, error } = await client
      .from('content_items')
      .select(ITEM_SELECT)
      .in('id', ids)
    if (error) throw new Error(error.message)
    const byId = new Map((data ?? []).map((r: any) => [r.id, mapItem(r)]))
    return ids.map((id) => byId.get(id)).filter((x): x is ContentItem => !!x)
  }

  const repo: ContentRepository = {
    async list(q: ContentQuery) {
      const { data, error } = await client.rpc('search_content', {
        q: q.q?.trim() || null,
        p_types: q.types?.length ? q.types : null,
        p_content_lang: q.contentLang ?? null,
        p_country: q.country ?? null,
        p_age: q.age ?? null,
        p_age_min: q.ageMin ?? null,
        p_age_max: q.ageMax ?? null,
        p_category: q.category ?? null,
        p_sort: q.featuredOnly ? 'featured' : (q.sort ?? 'newest'),
        p_limit: q.limit ?? 24,
        p_offset: q.offset ?? 0,
      })
      if (error) throw new Error(error.message)
      let rows = (data ?? []) as { id: string; featured: boolean }[]
      if (q.featuredOnly) rows = rows.filter((r) => r.featured)
      return hydrate(rows.map((r) => r.id))
    },
    async get(slug) {
      const { data, error } = await client
        .from('content_items')
        .select(ITEM_SELECT)
        .eq('slug', slug)
        .maybeSingle()
      if (error) throw new Error(error.message)
      return data ? mapItem(data) : null
    },
    async related(item, limit = 6) {
      const same = (
        await repo.list({
          types: [item.contentType],
          category: item.categorySlug,
          limit: limit + 1,
        })
      ).filter((r) => r.id !== item.id)
      if (same.length >= limit) return same.slice(0, limit)
      const more = await repo.list({
        types: [item.contentType],
        limit: limit + 2,
      })
      return [
        ...same,
        ...more.filter(
          (r) => r.id !== item.id && !same.some((s) => s.id === r.id),
        ),
      ].slice(0, limit)
    },
    async countries(): Promise<Country[]> {
      const { data, error } = await client
        .from('countries')
        .select('code,names,region')
        .order('code')
      if (error) throw new Error(error.message)
      return (data ?? []).map((c: any) => ({
        code: c.code,
        name: c.names?.en ?? c.code,
        region: c.region,
      }))
    },
    async categories(type?: ContentType): Promise<Category[]> {
      let qb = client
        .from('categories')
        .select('slug,content_type,names,sort')
        .order('sort')
      if (type) qb = qb.eq('content_type', type)
      const { data, error } = await qb
      if (error) throw new Error(error.message)
      return (data ?? []).map((c: any) => ({
        slug: c.slug,
        contentType: c.content_type,
        name: c.names?.en ?? c.slug,
      }))
    },
    async contentLanguages(types) {
      const items = await repo.list({ types, limit: 100 })
      return [
        ...new Set(
          items.flatMap((i) =>
            i.translations
              .filter((t) => t.status === 'complete')
              .map((t) => t.language),
          ),
        ),
      ]
    },
  }
  return repo
}
