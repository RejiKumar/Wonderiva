import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, createDb } from './harness'

const EDITOR = '00000000-0000-0000-0000-0000000000e1'
const ADMIN = '00000000-0000-0000-0000-0000000000a1'
const NOBODY = '00000000-0000-0000-0000-0000000000b1'
let db: PGlite

beforeAll(async () => {
  db = await createDb()
  await db.exec(`insert into auth.users(id) values ('${EDITOR}'),('${ADMIN}'),('${NOBODY}');
    insert into public.user_roles values ('${EDITOR}','editor'),('${ADMIN}','admin');`)
})
afterAll(async () => {
  await db.close()
})

const count = async (sql: string) =>
  Number(((await db.query<{ n: string }>(sql)).rows[0] as { n: string }).n)
const asCount = (
  role: 'anon' | 'authenticated',
  uid: string | null,
  sql: string,
) =>
  as(db, role, uid, async () =>
    Number((await db.query<{ n: string }>(sql)).rows[0]!.n),
  )

describe('seed (CAT-1, CAT-5)', () => {
  it('seeds all nine languages and flags every item as sample', async () => {
    expect(await count('select count(*) n from public.languages')).toBe(9)
    expect(
      await count(
        'select count(*) n from public.content_items where not is_sample',
      ),
    ).toBe(0)
    expect(
      await count(
        "select count(*) n from public.content_items where status='published'",
      ),
    ).toBeGreaterThanOrEqual(35)
  })
  it('covers every seeded content type with published items', async () => {
    const r = await db.query<{ content_type: string }>(
      "select distinct content_type from public.content_items where status='published'",
    )
    expect(r.rows.map((x) => x.content_type).sort()).toEqual([
      'activity',
      'discovery',
      'game',
      'memory',
      'song',
      'story',
    ])
  })
  it('keeps translations as child rows, not duplicated items (CAT-2)', async () => {
    expect(
      await count(
        "select count(*) n from public.content_items where slug='the-crow-and-the-clever-pot'",
      ),
    ).toBe(1)
    expect(
      await count(
        "select count(*) n from public.content_translations t join public.content_items i on i.id=t.content_id where i.slug='the-crow-and-the-clever-pot'",
      ),
    ).toBe(4)
  })
})

describe('RLS (CAT-3, SEC-1)', () => {
  const ins = (slug: string) =>
    `insert into public.content_items(slug,content_type,original_language) values ('${slug}','story','en')`
  it('anon sees published items only', async () => {
    await db.exec(ins('hidden-draft'))
    expect(
      await asCount(
        'anon',
        null,
        "select count(*) n from public.content_items where slug='hidden-draft'",
      ),
    ).toBe(0)
  })
  it('anon cannot write content', async () => {
    await expect(
      as(db, 'anon', null, () => db.exec(ins('x'))),
    ).rejects.toThrow()
  })
  it('authenticated non-staff cannot write or read roles', async () => {
    await expect(
      as(db, 'authenticated', NOBODY, () => db.exec(ins('y'))),
    ).rejects.toThrow()
    expect(
      await asCount(
        'authenticated',
        NOBODY,
        'select count(*) n from public.user_roles',
      ),
    ).toBe(0)
  })
  it('editor can read drafts and create items', async () => {
    expect(
      await asCount(
        'authenticated',
        EDITOR,
        "select count(*) n from public.content_items where slug='hidden-draft'",
      ),
    ).toBe(1)
    await as(db, 'authenticated', EDITOR, () => db.exec(ins('editor-made')))
  })
  it('editor cannot delete, admin can', async () => {
    await as(db, 'authenticated', EDITOR, () =>
      db.exec("delete from public.content_items where slug='editor-made'"),
    )
    expect(
      await count(
        "select count(*) n from public.content_items where slug='editor-made'",
      ),
    ).toBe(1)
    await as(db, 'authenticated', ADMIN, () =>
      db.exec("delete from public.content_items where slug='editor-made'"),
    )
    expect(
      await count(
        "select count(*) n from public.content_items where slug='editor-made'",
      ),
    ).toBe(0)
  })
  it('anon cannot see unfinished translations of published items', async () => {
    await db.exec(
      "insert into public.content_translations(content_id,language,title,status) select id,'fr','Brouillon','draft' from public.content_items where slug='sun-and-wind'",
    )
    expect(
      await asCount(
        'anon',
        null,
        "select count(*) n from public.content_translations where title='Brouillon'",
      ),
    ).toBe(0)
  })
})

describe('workflow + validation (CMS-2, CMS-4)', () => {
  it('rejects draft to published', async () => {
    await db.exec(
      "insert into public.content_items(slug,content_type,original_language,thumbnail_url) values ('wf1','story','en','/t.svg')",
    )
    await expect(
      db.exec(
        "update public.content_items set status='published' where slug='wf1'",
      ),
    ).rejects.toThrow(/invalid status transition/)
  })
  it('blocks publish without thumbnail or English translation', async () => {
    await db.exec(
      "insert into public.content_items(slug,content_type,original_language) values ('wf2','story','en')",
    )
    await db.exec(
      "update public.content_items set status='review' where slug='wf2'",
    )
    await expect(
      db.exec(
        "update public.content_items set status='published' where slug='wf2'",
      ),
    ).rejects.toThrow(/thumbnail/)
    await db.exec(
      "update public.content_items set thumbnail_url='/t.svg' where slug='wf2'",
    )
    await expect(
      db.exec(
        "update public.content_items set status='published' where slug='wf2'",
      ),
    ).rejects.toThrow(/English/)
    await db.exec(
      "insert into public.content_translations(content_id,language,title,status) select id,'en','Ok','complete' from public.content_items where slug='wf2'",
    )
    await db.exec(
      "update public.content_items set status='published' where slug='wf2'",
    )
    expect(
      await count(
        "select count(*) n from public.content_items where slug='wf2' and published_at is not null",
      ),
    ).toBe(1)
  })
  it('enforces age, slug and url constraints', async () => {
    await expect(
      db.exec(
        "insert into public.content_items(slug,content_type,original_language,age_min,age_max) values ('bad','story','en',9,3)",
      ),
    ).rejects.toThrow()
    await expect(
      db.exec(
        "insert into public.content_items(slug,content_type,original_language) values ('Bad Slug','story','en')",
      ),
    ).rejects.toThrow()
    await expect(
      db.exec(
        "insert into public.media_assets(content_id,kind,url) select id,'audio','javascript:alert(1)' from public.content_items limit 1",
      ),
    ).rejects.toThrow()
  })
})

describe('search (I18N-8, MOD-SEARCH)', () => {
  const search = async (args: string) =>
    (
      await db.query<{ slug: string }>(
        `select slug from public.search_content(${args})`,
      )
    ).rows.map((r) => r.slug)
  it('finds Tamil text regardless of interface language', async () => {
    expect(await search("q => 'காகம்'")).toContain(
      'the-crow-and-the-clever-pot',
    )
  })
  it('finds Japanese, Arabic, Hindi and Chinese text', async () => {
    expect(await search("q => 'さくら'")).toContain('sakura-breeze')
    expect(await search("q => 'نجمة'")).toContain(
      'the-desert-and-the-little-star',
    )
    expect(await search("q => 'सूरज'")).toContain('sun-and-wind')
    expect(await search("q => '灯笼'")).toContain('the-paper-lantern-festival')
  })
  it('filters by content language independent of text', async () => {
    expect(
      await search("p_types => array['story'], p_content_lang => 'ta'"),
    ).toEqual(['the-crow-and-the-clever-pot'])
  })
  it('filters by type, country, age and category', async () => {
    expect((await search("p_types => array['game']")).length).toBe(5)
    expect(
      await search("p_country => 'JP', p_types => array['discovery']"),
    ).toEqual(['discover-japan'])
    expect(await search("p_age => 1, p_types => array['story']")).toEqual([])
    expect(await search("p_category => 'lullabies'")).toHaveLength(2)
  })
  it('does not treat wildcards specially and returns empty for no match', async () => {
    expect(await search("q => '%'")).toHaveLength(24)
    expect(await search("q => 'zzzzqqqq'")).toEqual([])
  })
  it('never returns unpublished items', async () => {
    expect(await search("q => 'hidden-draft'")).toEqual([])
  })
  it('paginates with a capped page size', async () => {
    expect(await search('p_limit => 5')).toHaveLength(5)
    expect((await search('p_limit => 100')).length).toBeGreaterThanOrEqual(36)
  })
})
