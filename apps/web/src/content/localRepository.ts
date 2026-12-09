/**
 * Local data source: the REAL migrations + seed running in in-browser Postgres (PGlite).
 * Used for development and e2e only (VITE_DATA_SOURCE=local) — never in production builds
 * that point at Supabase. It exercises the same SQL, RLS, triggers and search_content RPC,
 * so it is not a mock API (spec CAT-4, architecture ADR-003).
 */
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import bootstrap from '../../../../supabase/tests/bootstrap.sql?raw'
import seed from '../../../../supabase/seed.sql?raw'
import type { AdminRepository, MediaInput, NewItemInput } from './admin'
import { mapItem } from './supabaseRepository'
import type {
  Category,
  ContentItem,
  ContentQuery,
  ContentRepository,
  ContentType,
  Country,
} from './types'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const LOCAL_STAFF_ID = '00000000-0000-0000-0000-00000000ad01'

// Every migration, in file-name order, so the local database has the same schema, grants and policies
// as a deployed one (storage steps are no-ops without the storage schema).
const migrations = Object.entries(
  import.meta.glob<string>('../../../../supabase/migrations/*.sql', {
    query: '?raw',
    import: 'default',
    eager: true,
  }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, sql]) => sql)

const ITEM_JSON = `to_jsonb(i) || jsonb_build_object(
  'categories', (select jsonb_build_object('slug', c.slug) from public.categories c where c.id = i.category_id),
  'cultures', (select jsonb_build_object('slug', u.slug) from public.cultures u where u.id = i.culture_id),
  'content_translations', (select coalesce(jsonb_agg(to_jsonb(t) - 'content_id' order by t.language), '[]'::jsonb) from public.content_translations t where t.content_id = i.id),
  'media_assets', (select coalesce(jsonb_agg(to_jsonb(m) order by m.sort, m.created_at), '[]'::jsonb) from public.media_assets m where m.content_id = i.id),
  'content_topics', (select coalesce(jsonb_agg(jsonb_build_object('topics', jsonb_build_object('slug', tp.slug))), '[]'::jsonb) from public.content_topics ct join public.topics tp on tp.id = ct.topic_id where ct.content_id = i.id)
) as r`

let dbPromise: Promise<PGlite> | null = null
function getDb(): Promise<PGlite> {
  dbPromise ??= (async () => {
    const db = new PGlite({ extensions: { pg_trgm } })
    await db.exec(bootstrap)
    for (const migration of migrations) await db.exec(migration)
    await db.exec(seed)
    await db.exec(
      `insert into auth.users(id,email) values ('${LOCAL_STAFF_ID}','local-staff@example.invalid');
       insert into public.user_roles values ('${LOCAL_STAFF_ID}','admin');`,
    )
    return db
  })()
  return dbPromise
}

async function run<T>(
  role: 'anon' | 'authenticated',
  fn: (q: (sql: string, params?: any[]) => Promise<any[]>) => Promise<T>,
): Promise<T> {
  const db = await getDb()
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`)
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [
      role === 'authenticated' ? LOCAL_STAFF_ID : '',
    ])
    return fn(
      async (sql, params) => (await tx.query(sql, params)).rows as any[],
    )
  })
}

export function createLocalRepository(): ContentRepository {
  const repo: ContentRepository = {
    async list(q: ContentQuery) {
      const rows = await run('anon', (sql) =>
        sql(
          `select ${ITEM_JSON} from public.search_content($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) i`,
          [
            q.q?.trim() || null,
            q.types?.length ? q.types : null,
            q.contentLang ?? null,
            q.country ?? null,
            q.age ?? null,
            q.category ?? null,
            q.featuredOnly ? 'featured' : (q.sort ?? 'newest'),
            q.limit ?? 24,
            q.offset ?? 0,
            q.ageMin ?? null,
            q.ageMax ?? null,
          ],
        ),
      )
      const items = rows.map((r) => mapItem(r.r))
      return q.featuredOnly ? items.filter((i) => i.featured) : items
    },
    async get(slug) {
      const rows = await run('anon', (sql) =>
        sql(
          `select ${ITEM_JSON} from public.content_items i where i.slug = $1`,
          [slug],
        ),
      )
      return rows[0] ? mapItem(rows[0].r) : null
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
      const rows = await run('anon', (sql) =>
        sql('select code, names, region from public.countries order by code'),
      )
      return rows.map((c) => ({
        code: c.code,
        name: c.names?.en ?? c.code,
        region: c.region,
      }))
    },
    async categories(type?: ContentType): Promise<Category[]> {
      const rows = await run('anon', (sql) =>
        sql(
          'select slug, content_type, names from public.categories where ($1::text is null or content_type = $1) order by sort',
          [type ?? null],
        ),
      )
      return rows.map((c) => ({
        slug: c.slug,
        contentType: c.content_type,
        name: c.names?.en ?? c.slug,
      }))
    },
    async contentLanguages(types) {
      const rows = await run('anon', (sql) =>
        sql(
          `select distinct t.language from public.content_translations t join public.content_items i on i.id = t.content_id
           where t.status = 'complete' and i.status = 'published' and ($1::text[] is null or i.content_type = any($1)) order by 1`,
          [types?.length ? types : null],
        ),
      )
      return rows.map((r) => r.language as string)
    },
  }
  return repo
}

export function createLocalAdmin(): AdminRepository {
  const one = async (id: string) => {
    const rows = await run('authenticated', (sql) =>
      sql(`select ${ITEM_JSON} from public.content_items i where i.id = $1`, [
        id,
      ]),
    )
    return mapItem(rows[0].r) as ContentItem
  }
  const categoryId = `(select id from public.categories where slug = $X)`
  return {
    async list(f) {
      const rows = await run('authenticated', (sql) =>
        sql(
          `select ${ITEM_JSON} from public.content_items i where ($1::text is null or i.status = $1) and ($2::text is null or i.content_type = $2)
           and ($3::text is null or i.search_text like '%' || $3 || '%' or i.slug like '%' || $3 || '%') order by i.updated_at desc limit 200`,
          [
            f.status ?? null,
            f.type ?? null,
            f.q?.trim() ? f.q.trim().toLowerCase().replace(/[%_]/g, '') : null,
          ],
        ),
      )
      return rows.map((r) => mapItem(r.r))
    },
    async create(i: NewItemInput) {
      const rows = await run('authenticated', (sql) =>
        sql(
          `insert into public.content_items (slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code)
           values ($1,$2,$3,$4,$5,$6,${categoryId.replace('$X', '$7')},$8) returning id`,
          [
            i.slug,
            i.contentType,
            i.originalLanguage,
            i.ageMin,
            i.ageMax,
            i.thumbnailUrl || null,
            i.categorySlug,
            i.countryCode,
          ],
        ),
      )
      return one(rows[0].id)
    },
    async updateMeta(id, p) {
      // One statement for every changed field, so a rejected value leaves all of them as they were (moving
      // the range from 3-10 to 11-12 in two steps would break age_min <= age_max in between).
      const sets: string[] = []
      const args: unknown[] = [id]
      const set = (column: string, value: unknown) => {
        args.push(value)
        sets.push(`${column} = $${args.length}`)
      }
      if (p.thumbnailUrl !== undefined)
        set('thumbnail_url', p.thumbnailUrl.trim() || null)
      if (p.ageMin !== undefined) set('age_min', p.ageMin)
      if (p.ageMax !== undefined) set('age_max', p.ageMax)
      if (p.countryCode !== undefined) set('country_code', p.countryCode)
      await run('authenticated', async (sql) => {
        if (p.categorySlug !== undefined) {
          if (p.categorySlug === null) set('category_id', null)
          else {
            const found = await sql(
              'select id from public.categories where slug = $1',
              [p.categorySlug],
            )
            // An unknown category must not quietly clear the one the item has.
            if (!found.length) throw new Error('Unknown category')
            set('category_id', found[0].id)
          }
        }
        if (!sets.length) return
        const done = await sql(
          `update public.content_items set ${sets.join(', ')} where id = $1 returning id`,
          args,
        )
        if (!done.length) throw new Error('Nothing was updated')
      })
    },
    async upsertTranslation(id, t) {
      await run('authenticated', (sql) =>
        sql(
          `insert into public.content_translations (content_id, language, title, description, body, status) values ($1,$2,$3,$4,$5::jsonb,$6)
           on conflict (content_id, language) do update set title = excluded.title, description = excluded.description, body = excluded.body, status = excluded.status`,
          [
            id,
            t.language,
            t.title,
            t.description,
            t.body ? JSON.stringify(t.body) : null,
            t.status,
          ],
        ),
      )
    },
    async addMedia(id, m: MediaInput) {
      await run('authenticated', (sql) =>
        sql(
          'insert into public.media_assets (content_id, kind, language, url, mime, label) values ($1,$2,$3,$4,$5,$6)',
          [id, m.kind, m.language, m.url, m.mime, m.label],
        ),
      )
    },
    async removeMedia(mediaId) {
      await run('authenticated', (sql) =>
        sql('delete from public.media_assets where id = $1', [mediaId]),
      )
    },
    async setStatus(id, status) {
      await run('authenticated', (sql) =>
        sql('update public.content_items set status = $2 where id = $1', [
          id,
          status,
        ]),
      )
    },
    async setFeatured(id, featured) {
      await run('authenticated', (sql) =>
        sql('update public.content_items set featured = $2 where id = $1', [
          id,
          featured,
        ]),
      )
    },
  }
}
