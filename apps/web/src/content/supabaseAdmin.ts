import type { SupabaseClient } from '@supabase/supabase-js'
import type { AdminRepository, NewItemInput } from './admin'
import { ITEM_SELECT, mapItem } from './supabaseRepository'

/* eslint-disable @typescript-eslint/no-explicit-any */
function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

export function createSupabaseAdmin(client: SupabaseClient): AdminRepository {
  async function lookup(
    table: 'categories',
    slug: string | null,
  ): Promise<string | null> {
    if (!slug) return null
    const { data, error } = await client
      .from(table)
      .select('id')
      .eq('slug', slug)
      .maybeSingle()
    fail(error)
    // An unknown category must not quietly clear the one the item has.
    if (!(data as any)?.id) throw new Error('Unknown category')
    return (data as any).id
  }
  const admin: AdminRepository = {
    async list(f) {
      let qb = client
        .from('content_items')
        .select(ITEM_SELECT)
        .order('updated_at', { ascending: false })
        .limit(200)
      if (f.status) qb = qb.eq('status', f.status)
      if (f.type) qb = qb.eq('content_type', f.type)
      if (f.q?.trim())
        qb = qb.ilike(
          'search_text',
          `%${f.q.trim().toLowerCase().replace(/[%_]/g, '')}%`,
        )
      const { data, error } = await qb
      fail(error)
      return (data ?? []).map(mapItem)
    },
    async create(i: NewItemInput) {
      const { data, error } = await client
        .from('content_items')
        .insert({
          slug: i.slug,
          content_type: i.contentType,
          original_language: i.originalLanguage,
          age_min: i.ageMin,
          age_max: i.ageMax,
          thumbnail_url: i.thumbnailUrl || null,
          category_id: await lookup('categories', i.categorySlug),
          country_code: i.countryCode,
        })
        .select(ITEM_SELECT)
        .single()
      fail(error)
      return mapItem(data)
    },
    async updateMeta(id, p) {
      const patch: Record<string, unknown> = {}
      if (p.thumbnailUrl !== undefined)
        patch.thumbnail_url = p.thumbnailUrl.trim() || null
      if (p.ageMin !== undefined) patch.age_min = p.ageMin
      if (p.ageMax !== undefined) patch.age_max = p.ageMax
      if (p.countryCode !== undefined) patch.country_code = p.countryCode
      if (p.categorySlug !== undefined)
        patch.category_id = await lookup('categories', p.categorySlug)
      if (!Object.keys(patch).length) return
      // One request for every changed field. A row that policy hides from the caller is not an error to
      // PostgREST: it simply matches nothing, so ask for the row back and refuse to report success without it.
      const { data, error } = await client
        .from('content_items')
        .update(patch)
        .eq('id', id)
        .select('id')
      fail(error)
      if (!data?.length) throw new Error('Nothing was updated')
    },
    async upsertTranslation(id, t) {
      fail(
        (
          await client.from('content_translations').upsert({
            content_id: id,
            language: t.language,
            title: t.title,
            description: t.description,
            body: t.body,
            status: t.status,
          })
        ).error,
      )
    },
    async addMedia(id, m) {
      fail(
        (
          await client.from('media_assets').insert({
            content_id: id,
            kind: m.kind,
            language: m.language,
            url: m.url,
            mime: m.mime,
            label: m.label,
          })
        ).error,
      )
    },
    async removeMedia(mediaId) {
      fail((await client.from('media_assets').delete().eq('id', mediaId)).error)
    },
    async setStatus(id, status) {
      fail(
        (await client.from('content_items').update({ status }).eq('id', id))
          .error,
      )
    },
    async setFeatured(id, featured) {
      fail(
        (await client.from('content_items').update({ featured }).eq('id', id))
          .error,
      )
    },
  }
  return admin
}
