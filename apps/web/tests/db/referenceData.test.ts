import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import en from '../../src/i18n/locales/en/common.json'
import { LANGUAGES } from '../../src/i18n/languages'
import { as, createDb, type DefaultPrivileges } from './harness'
import { RUNNER_NAMES, RUNNERS, statements } from './runners'

// OPS-1: the production reference data (supabase/reference), on a database that has the migrations and
// no development seed.
const SCRIPT = resolve(
  __dirname,
  '../../../../supabase/reference/production-reference-data.sql',
)
const ADMIN = '00000000-0000-0000-0000-0000000000a1'
const PARENT = '00000000-0000-0000-0000-00000000000a'
const REFERENCE = ['languages', 'countries', 'categories']
const MUST_STAY_EMPTY = [
  'auth.users',
  'public.parents',
  'public.children',
  'public.user_roles',
  'public.cultures',
  'public.topics',
  'public.content_items',
  'public.content_translations',
  'public.media_assets',
  'public.content_topics',
]

async function applyReference(db: PGlite) {
  try {
    await db.exec(readFileSync(SCRIPT, 'utf8'))
  } catch (e) {
    await db.exec('rollback')
    throw e
  }
}

const rows = async <T = Record<string, unknown>>(db: PGlite, sql: string) =>
  (await db.query<T>(sql)).rows
const count = async (db: PGlite, table: string) =>
  (await rows<{ n: number }>(db, `select count(*)::int n from ${table}`))[0]!.n
/** Every reference row with the transaction that last wrote it: equal snapshots mean nothing was written. */
async function snapshot(db: PGlite) {
  const out: Record<string, unknown> = {}
  for (const t of REFERENCE)
    out[t] = await rows(
      db,
      `select xmin::text written_by, r.* from public.${t} r order by to_jsonb(r)::text`,
    )
  return out
}
const access = async (db: PGlite) => ({
  policies: await rows(
    db,
    'select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies order by 1,2,3',
  ),
  tables: await rows(
    db,
    `select c.relname, coalesce(c.relacl::text,'') acl, c.relrowsecurity,
            coalesce((select string_agg(a.attname || '=' || a.attacl::text, ',' order by a.attnum)
                      from pg_attribute a where a.attrelid = c.oid and a.attacl is not null),'') cols
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`,
  ),
  functions: await rows(
    db,
    `select proname, coalesce(proacl::text,'') acl from pg_proc
      where pronamespace = 'public'::regnamespace order by 1, 2`,
  ),
})

// The statement the app's "create draft" form sends (content/supabaseAdmin.ts), as a signed-in staff member.
const createDraft = (
  db: PGlite,
  user: string,
  o: {
    slug: string
    type?: string
    lang?: string
    category?: string | null
    country?: string | null
    thumbnail?: string | null
  },
) =>
  as(db, 'authenticated', user, () =>
    db.query<{ id: string; status: string; category_id: string | null }>(
      `insert into public.content_items
         (slug, content_type, original_language, age_min, age_max, thumbnail_url, category_id, country_code)
       values ($1, $2, $3, 3, 10, $4, (select id from public.categories where slug = $5), $6)
       returning id, status, category_id`,
      [
        o.slug,
        o.type ?? 'story',
        o.lang ?? 'en',
        o.thumbnail ?? null,
        o.category ?? null,
        o.country ?? null,
      ],
    ),
  )
const staffRun = (db: PGlite, sql: string, params: unknown[] = []) =>
  as(db, 'authenticated', ADMIN, () => db.query(sql, params))
// An upsert through PostgREST updates every column it sends.
const saveTranslation = (db: PGlite, id: string, lang: string) =>
  staffRun(
    db,
    `insert into public.content_translations (content_id, language, title, description, body, status)
     values ($1, $2, $3, 'About it', null, 'complete')
     on conflict (content_id, language) do update set content_id = excluded.content_id,
       language = excluded.language, title = excluded.title, description = excluded.description,
       body = excluded.body, status = excluded.status`,
    [id, lang, `Title ${lang}`],
  )
const move = (db: PGlite, id: string, status: string) =>
  staffRun(db, 'update public.content_items set status = $2 where id = $1', [
    id,
    status,
  ])

/** The first administrator, made the way the runbook says: an Auth user, then a role row by the owner. */
const addPeople = (db: PGlite) =>
  db.exec(`insert into auth.users(id) values ('${ADMIN}'),('${PARENT}');
    insert into public.user_roles values ('${ADMIN}','admin');`)

describe('without the reference data (the state the migrations leave)', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false })
    await addPeople(db)
  })
  afterAll(async () => {
    await db.close()
  })

  it('has no reference rows', async () => {
    for (const t of [...REFERENCE, 'cultures', 'topics'])
      expect(await count(db, `public.${t}`), t).toBe(0)
  })
  it('an administrator cannot create a draft', async () => {
    await expect(createDraft(db, ADMIN, { slug: 'first' })).rejects.toThrow(
      /content_items_original_language_fkey/,
    )
  })
  it('and cannot add a language through the API', async () => {
    await expect(
      staffRun(
        db,
        "insert into public.languages(code, name_native, name_en) values ('en','English','English')",
      ),
    ).rejects.toThrow(/permission denied/)
  })
})

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'the reference data on a fresh project (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    let before: Awaited<ReturnType<typeof access>>
    beforeAll(async () => {
      db = await createDb({ seed: false, storage: true, defaultPrivileges })
      before = await access(db)
      await applyReference(db)
    })
    afterAll(async () => {
      await db.close()
    })

    it('adds the required languages, countries and categories only', async () => {
      expect(await count(db, 'public.languages')).toBe(9)
      expect(await count(db, 'public.countries')).toBe(12)
      expect(await count(db, 'public.categories')).toBe(17)
      for (const t of MUST_STAY_EMPTY) expect(await count(db, t), t).toBe(0)
    })
    it('changes no grant, policy or row-level security setting', async () => {
      expect(await access(db)).toEqual(before)
    })
    it('writes nothing when run again', async () => {
      const first = await snapshot(db)
      await applyReference(db)
      expect(await snapshot(db)).toEqual(first)
    })
    it('lets an administrator create drafts and publish one', async () => {
      await addPeople(db)
      for (const { code } of LANGUAGES) {
        const made = await createDraft(db, ADMIN, {
          slug: `draft-${code}`,
          lang: code,
        })
        expect(made.rows[0]!.status).toBe('draft')
      }
      const made = await createDraft(db, ADMIN, {
        slug: 'first-festival',
        type: 'discovery',
        lang: 'ta',
        category: 'festivals',
        country: 'IN',
      })
      const id = made.rows[0]!.id
      expect(made.rows[0]!.category_id).not.toBeNull()
      await saveTranslation(db, id, 'ta')
      await move(db, id, 'review')
      await expect(move(db, id, 'published')).rejects.toThrow(/thumbnail/)
      await staffRun(
        db,
        "update public.content_items set thumbnail_url = '/thumbs/first.svg' where id = $1",
        [id],
      )
      await expect(move(db, id, 'published')).rejects.toThrow(/English/)
      await saveTranslation(db, id, 'en')
      await saveTranslation(db, id, 'en') // saving an existing translation again
      await staffRun(
        db,
        "insert into public.media_assets (content_id, kind, language, url, mime, label) values ($1, 'audio', 'ta', '/a.mp3', 'audio/mpeg', 'Voice')",
        [id],
      )
      await move(db, id, 'published')
      await staffRun(
        db,
        'update public.content_items set featured = true where id = $1',
        [id],
      )
      const seen = await as(db, 'anon', null, () =>
        db.query<{ slug: string }>(
          "select slug from public.search_content(q => 'title ta', p_category => 'festivals', p_country => 'IN', p_content_lang => 'ta')",
        ),
      )
      expect(seen.rows).toEqual([{ slug: 'first-festival' }])
    })
    it('leaves anonymous visitors and parents as limited as before', async () => {
      const anon = (sql: string) => as(db, 'anon', null, () => db.query(sql))
      const parent = (sql: string) =>
        as(db, 'authenticated', PARENT, () => db.query(sql))
      expect(
        (await anon('select code from public.languages')).rows,
      ).toHaveLength(9)
      await expect(anon('select * from public.parents')).rejects.toThrow(
        /permission denied/,
      )
      await expect(
        anon("update public.categories set sort = 1 where slug = 'lullabies'"),
      ).rejects.toThrow(/permission denied/)
      await expect(parent('select * from public.languages')).rejects.toThrow(
        /permission denied/,
      )
      await expect(
        parent(
          "insert into public.countries(code, names, region) values ('ZZ', '{\"en\":\"Z\"}', 'asia')",
        ),
      ).rejects.toThrow(/permission denied/)
      await expect(
        createDraft(db, PARENT, { slug: 'by-a-parent' }),
      ).rejects.toThrow(/row-level security/)
      expect(
        (
          await anon(
            "select slug from public.content_items where status <> 'published'",
          )
        ).rows,
      ).toEqual([])
    })
    it('keeps later edits and extra rows when run again', async () => {
      await db.exec(`
        update public.categories set names = names || '{"ta":"தாலாட்டு"}', sort = 999 where slug = 'lullabies';
        update public.countries set names = '{"en":"Bharat"}', lat = 1 where code = 'IN';
        update public.languages set name_en = 'Edited', sort = 50, enabled = false where code = 'fr';
        insert into public.categories(slug, content_type, names) values ('added-later', 'story', '{"en":"Added"}');`)
      const edited = await snapshot(db)
      await applyReference(db)
      expect(await snapshot(db)).toEqual(edited)
    })
    it('restores a removed row and touches no other', async () => {
      await db.exec("delete from public.countries where code = 'IS'")
      const kept = await snapshot(db)
      await applyReference(db)
      expect(await count(db, 'public.countries')).toBe(12)
      const now = await snapshot(db)
      expect(now.languages).toEqual(kept.languages)
      expect(now.categories).toEqual(kept.categories)
    })
  },
)

describe('the reference data refuses to leave a wrong database', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false })
    await applyReference(db)
  })
  afterAll(async () => {
    await db.close()
  })

  it.each<[string, string, string, RegExp]>([
    [
      'a language with the wrong direction',
      "update public.languages set dir = 'ltr' where code = 'ar'",
      "update public.languages set dir = 'rtl' where code = 'ar'",
      /language ar has direction ltr/,
    ],
    [
      'a category for the wrong content type',
      "update public.categories set content_type = 'story' where slug = 'festivals'",
      "update public.categories set content_type = 'discovery' where slug = 'festivals'",
      /category festivals is for story content/,
    ],
    [
      'a blank English name',
      `update public.countries set names = '{"en":" "}' where code = 'JP'`,
      `update public.countries set names = '{"en":"Japan"}' where code = 'JP'`,
      /country JP has no English name/,
    ],
  ])('%s, changing nothing', async (_, conflict, repair, message) => {
    // One row is also missing: a refused run must not add it.
    await db.exec(
      `${conflict}; delete from public.categories where slug = 'lullabies';`,
    )
    const state = await snapshot(db)
    await expect(applyReference(db)).rejects.toThrow(message)
    expect(await snapshot(db)).toEqual(state)
    await db.exec(repair)
    await applyReference(db)
  })

  it('a required row that cannot be inserted', async () => {
    await db.exec(`delete from public.categories where slug = 'crafts';
      create function public.test_swallow() returns trigger language plpgsql as 'begin return null; end';
      create trigger test_swallow before insert on public.categories
        for each row execute function public.test_swallow();`)
    await expect(applyReference(db)).rejects.toThrow(
      /category crafts is missing/,
    )
    await db.exec(`drop trigger test_swallow on public.categories;
      drop function public.test_swallow();`)
  })

  it('a database without all the migrations', async () => {
    const old = await createDb({
      seed: false,
      stopBefore: '20261127130000_language_choice.sql',
    })
    await expect(applyReference(old)).rejects.toThrow(/apply all files/)
    expect(await count(old, 'public.languages')).toBe(0)
    await old.close()
  })

  it('an API role that tries to run it', async () => {
    await expect(
      as(db, 'authenticated', ADMIN, () => applyReference(db)),
    ).rejects.toThrow(/permission denied/)
  })
})

// L-5: a refused run commits nothing, however the file is run.
describe.each(RUNNER_NAMES)('the reference data, %s', (runner) => {
  const text = () => readFileSync(SCRIPT, 'utf8')

  it('a refused run commits nothing', async () => {
    const db = await createDb({ seed: false })
    await db.exec(`insert into public.languages(code, name_native, name_en, dir)
      values ('ar', 'x', 'Arabic', 'ltr')`)
    const before = await snapshot(db)
    await RUNNERS[runner]!(db, text(), async () => {
      expect(await snapshot(db)).toEqual(before)
    })
    expect(await snapshot(db)).toEqual(before)
    await db.close()
  })
  it('an allowed run applies everything', async () => {
    const db = await createDb({ seed: false })
    await RUNNERS[runner]!(db, text())
    for (const [t, n] of [
      ['languages', 9],
      ['countries', 12],
      ['categories', 17],
    ] as const)
      expect(await count(db, `public.${t}`), t).toBe(n)
    await db.close()
  })
})

// M-1: the file holds native language names, so it must not depend on the client's code page.
describe('the reference data and the client encoding', () => {
  const text = () => readFileSync(SCRIPT, 'utf8')
  const ascii = (s: string) => Buffer.byteLength(s, 'utf8') === s.length

  it('declares UTF-8 before the first character that needs it', () => {
    const [first, ...rest] = statements(text())
    expect(first!.replace(/--[^\n]*\n/g, '').trim()).toBe(
      "set client_encoding = 'UTF8';",
    )
    expect(ascii(first!), 'text before the declaration').toBe(true)
    expect(rest).toHaveLength(1)
  })
  it.each(
    LANGUAGES.filter((l) => !ascii(l.native)).map((l) => [l.code, l.native]),
  )('refuses a wrongly decoded name (%s), writing nothing', async (_, name) => {
    // what a client that reads the file with a one-byte code page would send
    const wrong = Buffer.from(name, 'utf8').toString('latin1')
    const db = await createDb({ seed: false })
    await expect(
      db.exec(text().replace(`'${name}'`, `'${wrong}'`)),
    ).rejects.toThrow(/encoding/)
    await db.exec('rollback')
    expect(await count(db, 'public.languages')).toBe(0)
    await db.close()
  })
  it.each([
    ['a tab and a line break', String.raw`E'{"en":"\\t\\n"}'`],
    ['not text', `'{"en":{"x":1}}'`],
  ])('refuses an English name that is %s', async (_, names) => {
    const db = await createDb({ seed: false })
    await applyReference(db)
    await db.exec(
      `update public.countries set names = ${names} where code = 'JP'`,
    )
    await expect(applyReference(db)).rejects.toThrow(
      /country JP has no English name/,
    )
    await db.close()
  })
})

describe('the reference data and the project definitions agree', () => {
  let reference: PGlite
  let seeded: PGlite
  beforeAll(async () => {
    reference = await createDb({ seed: false })
    await applyReference(reference)
    seeded = await createDb()
  })
  afterAll(async () => {
    await reference.close()
    await seeded.close()
  })

  it('has exactly the languages the interface offers', async () => {
    expect(
      await rows(
        reference,
        'select code, name_native native, dir from public.languages order by sort',
      ),
    ).toEqual(LANGUAGES.map(({ code, native, dir }) => ({ code, native, dir })))
  })
  it('has exactly the categories the interface translates', async () => {
    const slugs = await rows<{ slug: string }>(
      reference,
      'select slug from public.categories',
    )
    expect(slugs.map((r) => r.slug).sort()).toEqual(Object.keys(en.cat).sort())
  })
  it.each([
    'select * from public.languages order by code',
    'select * from public.countries order by code',
    'select slug, content_type, names, sort from public.categories order by slug',
  ])('equals the rows of the development seed: %s', async (sql) => {
    expect(await rows(reference, sql)).toEqual(await rows(seeded, sql))
  })
  it('can be run on a database that already has the seed, writing nothing', async () => {
    const state = await snapshot(seeded)
    const items = await rows(
      seeded,
      'select xmin::text, id from public.content_items order by id',
    )
    await applyReference(seeded)
    expect(await snapshot(seeded)).toEqual(state)
    expect(
      await rows(
        seeded,
        'select xmin::text, id from public.content_items order by id',
      ),
    ).toEqual(items)
  })
})
