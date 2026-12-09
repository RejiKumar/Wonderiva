import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, createDb, type DefaultPrivileges } from './harness'

// CMS-1: staff set the category and country and edit the age range and thumbnail of an existing item.
// The columns were already granted (SEC-8); these tests pin that, and show what the database does with the
// values. Run on both default-privilege baselines, like the grant tests.
const EDITOR = '00000000-0000-0000-0000-0000000000e1'
const NOBODY = '00000000-0000-0000-0000-0000000000b1'
const row = (slug: string) =>
  `select slug, category_id, country_code, age_min, age_max, thumbnail_url, game_kind, status from public.content_items where slug = '${slug}'`

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'staff item details, default privileges %s',
  (baseline) => {
    let db: PGlite
    beforeAll(async () => {
      db = await createDb({ defaultPrivileges: baseline })
      await db.exec(`insert into auth.users(id) values ('${EDITOR}'),('${NOBODY}');
        insert into public.user_roles values ('${EDITOR}','editor');`)
      await db.exec(`insert into public.content_items(slug, content_type, original_language, age_min, age_max, thumbnail_url)
        values ('meta-draft','story','en',3,10,'/thumbs/a.svg'), ('meta-game','game','en',3,10,'/thumbs/a.svg')`)
    })
    afterAll(async () => {
      await db.close()
    })
    const staff = <T>(fn: () => Promise<T>) =>
      as(db, 'authenticated', EDITOR, fn)
    const read = async (slug: string) =>
      (await db.query<Record<string, unknown>>(row(slug))).rows[0]!
    const id = async (slug: string) =>
      (
        await db.query<{ id: string }>(
          `select id from public.content_items where slug='${slug}'`,
        )
      ).rows[0]!.id
    const category = async (slug: string) =>
      (
        await db.query<{ id: string }>(
          `select id from public.categories where slug='${slug}'`,
        )
      ).rows[0]!.id

    it('an editor sets category, country, age range and thumbnail in one statement', async () => {
      const cat = await category('animal-tales')
      await staff(() =>
        db.exec(`update public.content_items set category_id='${cat}', country_code='JP',
          age_min=4, age_max=9, thumbnail_url='/thumbs/b.png' where slug='meta-draft'`),
      )
      expect(await read('meta-draft')).toMatchObject({
        category_id: cat,
        country_code: 'JP',
        age_min: 4,
        age_max: 9,
        thumbnail_url: '/thumbs/b.png',
        status: 'draft',
      })
    })

    it('can clear category and country again', async () => {
      await staff(() =>
        db.exec(
          `update public.content_items set category_id=null, country_code=null where slug='meta-draft'`,
        ),
      )
      expect(await read('meta-draft')).toMatchObject({
        category_id: null,
        country_code: null,
      })
    })

    it('a whole new range goes in as one statement; two steps would break the rule between them', async () => {
      await staff(() =>
        db.exec(
          `update public.content_items set age_min=3, age_max=10 where slug='meta-draft'`,
        ),
      )
      await expect(
        staff(() =>
          db.exec(
            `update public.content_items set age_min=11 where slug='meta-draft'`,
          ),
        ),
      ).rejects.toThrow(/age_min|check/i)
      await staff(() =>
        db.exec(
          `update public.content_items set age_min=11, age_max=12 where slug='meta-draft'`,
        ),
      )
      expect(await read('meta-draft')).toMatchObject({
        age_min: 11,
        age_max: 12,
      })
    })

    it.each([
      ['a minimum above the maximum', 'age_min=9, age_max=3'],
      ['an age above 18', 'age_max=19'],
      ['a negative age', 'age_min=-1'],
      [
        'a category that does not exist',
        "category_id='00000000-0000-0000-0000-00000000dead'",
      ],
      ['a country that does not exist', "country_code='ZZ'"],
    ])('refuses %s and changes nothing', async (_, set) => {
      const before = await read('meta-draft')
      await expect(
        staff(() =>
          db.exec(
            `update public.content_items set thumbnail_url='/thumbs/zz.svg', ${set} where slug='meta-draft'`,
          ),
        ),
      ).rejects.toThrow()
      expect(await read('meta-draft')).toEqual(before)
    })

    it('a person with no staff role changes nothing', async () => {
      const before = await read('meta-draft')
      await as(db, 'authenticated', NOBODY, () =>
        db.exec(
          `update public.content_items set country_code='IN', age_min=0 where slug='meta-draft'`,
        ),
      ).catch(() => undefined) // policy may refuse loudly or match no row
      expect(await read('meta-draft')).toEqual(before)
      // matching no row is not an error, which is why the application asks for the row back
      const touched = await as(db, 'authenticated', NOBODY, () =>
        db.query(
          `update public.content_items set country_code='IN' where slug='meta-draft' returning id`,
        ),
      )
      expect(touched.rows).toEqual([])
    })

    it('anonymous visitors cannot write at all', async () => {
      await expect(
        as(db, 'anon', null, () =>
          db.exec(
            `update public.content_items set country_code='IN' where slug='meta-draft'`,
          ),
        ),
      ).rejects.toThrow(/permission denied/)
    })

    it('the writable columns are exactly the ones the staff screen edits, and game_kind is not among them', async () => {
      const can = async (column: string, role: string) =>
        (
          await db.query<{ ok: boolean }>(
            `select has_column_privilege('${role}', 'public.content_items', '${column}', 'UPDATE') ok`,
          )
        ).rows[0]!.ok
      for (const column of [
        'age_min',
        'age_max',
        'thumbnail_url',
        'category_id',
        'country_code',
        'status',
        'featured',
        'search_text',
      ])
        expect(await can(column, 'authenticated'), column).toBe(true)
      // Pending owner decision (docs/staff-games-security-decision.md): game_kind has no grant yet.
      for (const column of [
        'game_kind',
        'slug',
        'content_type',
        'original_language',
        'culture_id',
        'duration_sec',
        'is_sample',
        'published_at',
        'created_by',
        'id',
      ])
        expect(await can(column, 'authenticated'), column).toBe(false)
      for (const column of [
        'age_min',
        'country_code',
        'thumbnail_url',
        'game_kind',
      ])
        for (const role of ['anon', 'public'])
          expect(await can(column, role), `${role}.${column}`).toBe(false)
    })

    it('an editor cannot set the kind of a game today', async () => {
      await expect(
        staff(() =>
          db.exec(
            `update public.content_items set game_kind='memory' where slug='meta-game'`,
          ),
        ),
      ).rejects.toThrow(/permission denied/)
      expect((await read('meta-game')).game_kind).toBeNull()
    })

    it('visitors see the new country and category once the item is published, not before', async () => {
      const cat = await category('animal-tales')
      await staff(async () => {
        await db.exec(`update public.content_items set category_id='${cat}', country_code='JP',
          age_min=3, age_max=8 where slug='meta-draft'`)
        await db.exec(`insert into public.content_translations(content_id, language, title, description, status)
          values ('${await id('meta-draft')}','en','Meta draft','Meta text','complete')`)
      })
      const visible = () =>
        as(db, 'anon', null, async () =>
          (
            await db.query<{ slug: string }>(
              `select slug from public.search_content(null,null,null,'JP',null,null,'newest',50,0,null,null)`,
            )
          ).rows.map((r) => r.slug),
        )
      expect(await visible()).not.toContain('meta-draft')
      await staff(async () => {
        await db.exec(
          `update public.content_items set status='review' where slug='meta-draft'`,
        )
        await db.exec(
          `update public.content_items set status='published' where slug='meta-draft'`,
        )
      })
      expect(await visible()).toContain('meta-draft')
      // an edit after publishing keeps it published and keeps its other values
      await staff(() =>
        db.exec(
          `update public.content_items set age_max=9 where slug='meta-draft'`,
        ),
      )
      expect(await read('meta-draft')).toMatchObject({
        status: 'published',
        country_code: 'JP',
        age_max: 9,
        thumbnail_url: expect.any(String),
      })
    })

    it('known limit: the database itself does not stop clearing the thumbnail of a published item', async () => {
      // Only the staff screen refuses it (validateMeta). A database rule would be a migration: open decision.
      await staff(() =>
        db.exec(
          `update public.content_items set thumbnail_url=null where slug='meta-draft'`,
        ),
      )
      expect((await read('meta-draft')).thumbnail_url).toBeNull()
    })
  },
)
