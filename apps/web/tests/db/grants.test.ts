import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import {
  applyMigration,
  as,
  createDb,
  migrationFiles,
  type DefaultPrivileges,
  type Role,
} from './harness'

// SEC-8: the privileges after every migration (explicit grants 20261127100000, narrowed by 20261127120000).
// Grants decide whether a role may attempt an operation; RLS decides which rows. Positive and negative cases.
const GRANTS = '20261127100000_explicit_grants.sql'
const SUBSCRIPTIONS = '20261219100000_subscriptions.sql'
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const EDITOR = '00000000-0000-0000-0000-0000000000e1'
const ADMIN = '00000000-0000-0000-0000-0000000000a1'

const PUBLIC_TABLES = [
  'categories',
  'content_items',
  'content_topics',
  'content_translations',
  'countries',
  'cultures',
  'languages',
  'media_assets',
  'topics',
]
const PRIVATE_TABLES = ['children', 'parents', 'subscriptions', 'user_roles']
const ALL_TABLES = [...PUBLIC_TABLES, ...PRIVATE_TABLES].sort()
const API_ROLES = ['public', 'anon', 'authenticated', 'service_role'] as const

/** Everything an API role may hold. `UPDATE(a,b)` = column-level grant; anything absent is forbidden. */
const EXPECTED: Record<string, Record<string, string[]>> = {
  public: {},
  anon: Object.fromEntries(PUBLIC_TABLES.map((t) => [t, ['SELECT']])),
  authenticated: {
    categories: ['SELECT'],
    children: ['DELETE', 'INSERT(age_range,nickname,parent_id)', 'SELECT'],
    content_items: [
      'INSERT(age_max,age_min,category_id,content_type,country_code,original_language,slug,thumbnail_url)',
      'SELECT',
      'UPDATE(access,age_max,age_min,category_id,country_code,featured,search_text,status,thumbnail_url)',
    ],
    content_topics: ['SELECT'],
    content_translations: [
      'INSERT(body,content_id,description,language,status,title)',
      'SELECT',
      'UPDATE(body,content_id,description,language,status,title)',
    ],
    countries: ['SELECT'],
    cultures: ['SELECT'],
    media_assets: [
      'DELETE',
      'INSERT(content_id,kind,label,language,mime,url)',
      'SELECT',
    ],
    parents: ['SELECT', 'UPDATE(language)'],
    subscriptions: ['SELECT'],
    topics: ['SELECT'],
    user_roles: ['SELECT'],
  },
  // only the payment provider's server side writes subscriptions (SUB-6); it holds no other table
  service_role: { subscriptions: ['INSERT', 'SELECT', 'UPDATE'] },
}

/** The privileges before the subscriptions migration (a separate, later change). */
function withoutSubscriptions(held: Record<string, string[]>) {
  const rest = { ...held }
  delete rest.subscriptions
  if (rest.content_items)
    rest.content_items = rest.content_items.map((p) =>
      p.replace('UPDATE(access,', 'UPDATE('),
    )
  return rest
}
const EXPECTED_FUNCTIONS: Record<string, string[]> = {
  public: [],
  anon: ['is_staff', 'search_content'],
  authenticated: [
    'has_role',
    'is_staff',
    'refresh_search_text',
    'search_content',
  ],
  service_role: [],
}

async function tablePrivileges(db: PGlite, role: string) {
  const version = Number(
    (
      await db.query<{ v: string }>(
        "select current_setting('server_version_num') v",
      )
    ).rows[0]!.v,
  )
  const kinds = [
    'SELECT',
    'INSERT',
    'UPDATE',
    'DELETE',
    'TRUNCATE',
    'REFERENCES',
    'TRIGGER',
  ]
  if (version >= 170000) kinds.push('MAINTAIN')
  const found: Record<string, string[]> = {}
  const tables = await db.query<{ t: string }>(
    "select relname t from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r','v','m','p') order by 1",
  )
  for (const { t } of tables.rows) {
    const list: string[] = []
    for (const kind of kinds) {
      const whole = await db.query<{ ok: boolean }>(
        `select has_table_privilege('${role}', 'public.${t}', '${kind}') ok`,
      )
      if (whole.rows[0]!.ok) list.push(kind)
      else if (['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'].includes(kind)) {
        const cols = await db.query<{ c: string }>(
          `select attname c from pg_attribute where attrelid = 'public.${t}'::regclass and attnum > 0
             and not attisdropped and has_column_privilege('${role}', attrelid, attnum, '${kind}') order by 1`,
        )
        if (cols.rows.length)
          list.push(`${kind}(${cols.rows.map((r) => r.c).join(',')})`)
      }
    }
    if (list.length) found[t] = list.sort()
  }
  return found
}

/** Functions the migrations created (extension functions such as pg_trgm's are excluded). */
async function executable(db: PGlite, role: string) {
  const r = await db.query<{ f: string }>(
    `select p.proname f from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
        and has_function_privilege('${role}', p.oid, 'execute') order by 1`,
  )
  return r.rows.map((x) => x.f)
}

const policies = async (db: PGlite) =>
  (
    await db.query(
      'select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies order by 1,2,3',
    )
  ).rows

async function addPeople(db: PGlite) {
  await db.exec(`insert into auth.users(id) values ('${A}'),('${B}'),('${EDITOR}'),('${ADMIN}');
    insert into public.user_roles values ('${EDITOR}','editor'),('${ADMIN}','admin');
    update public.parents set language = 'ta' where id = '${B}';
    insert into public.children(parent_id, nickname, age_range) values ('${B}','Bee','4-6');`)
}

describe('the staging blocker, reproduced without the grants migration', () => {
  it('leaves signed-in parents without access to their own data', async () => {
    const db = await createDb({
      stopBefore: GRANTS,
      defaultPrivileges: 'revoked',
    })
    await addPeople(db)
    for (const sql of [
      'select * from public.parents',
      'select * from public.children',
    ])
      await expect(
        as(db, 'authenticated', B, () => db.query(sql)),
      ).rejects.toThrow(/permission denied/)
    await db.close()
  })
})

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'SEC-8 on a project with %s default privileges',
  (defaultPrivileges) => {
    let db: PGlite
    beforeAll(async () => {
      db = await createDb({ defaultPrivileges, storage: true })
      await addPeople(db)
    })
    afterAll(async () => {
      await db.close()
    })

    const run = (role: Role, uid: string | null, sql: string) =>
      as(db, role, uid, () => db.query<Record<string, unknown>>(sql))
    const rows = async (role: Role, uid: string | null, sql: string) =>
      (await run(role, uid, sql)).rows
    const changed = async (role: Role, uid: string | null, sql: string) =>
      (await run(role, uid, sql)).affectedRows
    const denied = (role: Role, uid: string | null, sql: string) =>
      expect(run(role, uid, sql), sql).rejects.toThrow(/permission denied/)
    const blockedByRls = (role: Role, uid: string, sql: string) =>
      expect(run(role, uid, sql), sql).rejects.toThrow(/row-level security/)
    const asOwner = async (sql: string) =>
      (await db.query<Record<string, unknown>>(sql)).rows

    describe('privilege inventory', () => {
      it.each(API_ROLES)(
        '%s holds exactly the documented table privileges',
        async (role) => {
          expect(await tablePrivileges(db, role)).toEqual(EXPECTED[role])
        },
      )
      it.each(API_ROLES)(
        '%s may execute exactly the documented functions',
        async (role) => {
          expect(await executable(db, role)).toEqual(EXPECTED_FUNCTIONS[role])
        },
      )
      it('keeps RLS enabled on every table', async () => {
        const r = await asOwner(
          "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by 1",
        )
        expect(r).toEqual(
          ALL_TABLES.map((relname) => ({ relname, relrowsecurity: true })),
        )
      })
      it('gives a table created later no API access until a migration grants it', async () => {
        await db.exec('create table public.zz_later (id int)')
        for (const role of API_ROLES)
          expect((await tablePrivileges(db, role)).zz_later).toBeUndefined()
        await db.exec('drop table public.zz_later')
      })
    })

    describe('public browsing (anon)', () => {
      it.each(PUBLIC_TABLES)('may read %s', async (table) => {
        await run('anon', null, `select * from public.${table}`)
      })
      it('searches and filters published content only', async () => {
        await db.exec(
          "insert into public.content_items(slug,content_type,original_language) values ('anon-hidden','story','en')",
        )
        const found = await rows(
          'anon',
          null,
          "select slug, status from public.search_content(p_limit => 100, p_age_min => 4, p_age_max => 6, p_category => 'lullabies')",
        )
        expect(found.length).toBeGreaterThan(0)
        const all = await rows(
          'anon',
          null,
          "select slug from public.content_items where status <> 'published'",
        )
        expect(all).toEqual([])
      })
      it.each(PRIVATE_TABLES)('may not read %s', async (table) => {
        await denied('anon', null, `select * from public.${table}`)
      })
      it.each(ALL_TABLES)('may not write or truncate %s', async (table) => {
        await denied('anon', null, `insert into public.${table} default values`)
        await denied('anon', null, `delete from public.${table}`)
        await denied('anon', null, `truncate public.${table}`)
      })
      it('may not call staff helpers directly', async () => {
        await denied('anon', null, "select public.has_role('admin')")
        await denied(
          'anon',
          null,
          'select public.refresh_search_text(gen_random_uuid())',
        )
      })
    })

    describe('grown-up account isolation', () => {
      it('shows a parent only their own account and child profiles', async () => {
        expect(
          await rows('authenticated', A, 'select id from public.parents'),
        ).toEqual([{ id: A }])
        expect(
          await rows('authenticated', A, 'select * from public.children'),
        ).toEqual([])
        expect(
          await rows(
            'authenticated',
            A,
            `select * from public.children where parent_id = '${B}'`,
          ),
        ).toEqual([])
        expect(
          await rows(
            'authenticated',
            B,
            'select nickname from public.children',
          ),
        ).toEqual([{ nickname: 'Bee' }])
      })
      it('shows nothing to a signed-in role without a user identity', async () => {
        expect(
          await rows('authenticated', null, 'select * from public.parents'),
        ).toEqual([])
        expect(
          await rows('authenticated', null, 'select * from public.children'),
        ).toEqual([])
      })
      it('lets a parent change only their own language', async () => {
        expect(
          await changed(
            'authenticated',
            A,
            `update public.parents set language = 'fr' where id = '${B}'`,
          ),
        ).toBe(0)
        // even without a filter, only the caller's row can change
        expect(
          await changed(
            'authenticated',
            A,
            "update public.parents set language = 'ml'",
          ),
        ).toBe(1)
        expect(
          await asOwner(
            `select language from public.parents where id = '${B}'`,
          ),
        ).toEqual([{ language: 'ta' }])
      })
      it('forbids every other change to accounts', async () => {
        await denied(
          'authenticated',
          A,
          `update public.parents set id = '${B}' where id = '${A}'`,
        )
        await denied(
          'authenticated',
          A,
          'update public.parents set created_at = now()',
        )
        await denied(
          'authenticated',
          A,
          `insert into public.parents(id) values ('${A}')`,
        )
        await denied('authenticated', A, 'delete from public.parents')
        await denied('authenticated', A, 'truncate public.parents cascade')
      })
      it('lets a parent add and remove their own child profile', async () => {
        const made = await rows(
          'authenticated',
          A,
          `insert into public.children(parent_id, nickname, age_range) values ('${A}','Ant','0-3') returning *`,
        )
        expect(made[0]).toMatchObject({ parent_id: A, nickname: 'Ant' })
        expect(
          await changed(
            'authenticated',
            A,
            `delete from public.children where nickname = 'Ant'`,
          ),
        ).toBe(1)
      })
      it('stops a parent writing under another parent', async () => {
        await blockedByRls(
          'authenticated',
          A,
          `insert into public.children(parent_id, nickname, age_range) values ('${B}','Evil','4-6')`,
        )
        expect(
          await changed(
            'authenticated',
            A,
            `delete from public.children where parent_id = '${B}'`,
          ),
        ).toBe(0)
        expect(
          await changed('authenticated', A, 'delete from public.children'),
        ).toBe(0)
        expect(await asOwner('select nickname from public.children')).toEqual([
          { nickname: 'Bee' },
        ])
      })
      it('forbids editing child rows and choosing server-set columns', async () => {
        await denied(
          'authenticated',
          B,
          "update public.children set nickname = 'x'",
        )
        await denied(
          'authenticated',
          B,
          `update public.children set parent_id = '${A}'`,
        )
        await denied(
          'authenticated',
          B,
          `insert into public.children(id, parent_id, nickname, age_range) values (gen_random_uuid(),'${B}','I','4-6')`,
        )
        await denied(
          'authenticated',
          B,
          `insert into public.children(parent_id, nickname, age_range, created_at) values ('${B}','C','4-6', now())`,
        )
        await denied('authenticated', B, 'truncate public.children')
      })
      it.each([
        ['editor', EDITOR],
        ['admin', ADMIN],
      ])('keeps other families private from an %s', async (_role, staff) => {
        expect(
          await rows('authenticated', staff, 'select id from public.parents'),
        ).toEqual([{ id: staff }])
        expect(
          await rows('authenticated', staff, 'select * from public.children'),
        ).toEqual([])
        expect(
          await changed('authenticated', staff, 'delete from public.children'),
        ).toBe(0)
      })
    })

    describe('signed-in non-staff', () => {
      it('sees no drafts and no roles', async () => {
        expect(
          await rows(
            'authenticated',
            A,
            "select * from public.content_items where status <> 'published'",
          ),
        ).toEqual([])
        expect(
          await rows('authenticated', A, 'select * from public.user_roles'),
        ).toEqual([])
      })
      it('cannot create or change content (RLS)', async () => {
        await blockedByRls(
          'authenticated',
          A,
          "insert into public.content_items(slug,content_type,original_language) values ('mine','story','en')",
        )
        await blockedByRls(
          'authenticated',
          A,
          "insert into public.content_translations(content_id,language,title) select id,'ar','x' from public.content_items limit 1",
        )
        await blockedByRls(
          'authenticated',
          A,
          "insert into public.media_assets(content_id,kind,url) select id,'image','/x.png' from public.content_items limit 1",
        )
        for (const sql of [
          "update public.content_items set status = 'archived'",
          "update public.content_translations set title = 'x'",
          'delete from public.media_assets',
        ])
          expect(await changed('authenticated', A, sql), sql).toBe(0)
        await denied('authenticated', A, 'delete from public.content_items')
      })
    })

    describe('staff content management (CMS-1..4)', () => {
      const SLUG = 'grant-flow-tale'
      const id = `(select id from public.content_items where slug = '${SLUG}')`
      // PostgREST upsert updates every column it was sent, including the conflict key.
      const upsert = (title: string) => `insert into public.content_translations
        (content_id, language, title, description, body, status) values (${id}, 'en', '${title}', 'd', null, 'complete')
        on conflict (content_id, language) do update set content_id = excluded.content_id,
          language = excluded.language, title = excluded.title, description = excluded.description,
          body = excluded.body, status = excluded.status`

      it('runs the whole create, translate, media, review and publish flow as an editor', async () => {
        await run(
          'authenticated',
          EDITOR,
          `insert into public.content_items(slug,content_type,original_language,age_min,age_max,thumbnail_url,category_id,country_code)
           values ('${SLUG}','story','en',3,8,'/t.svg',(select id from public.categories limit 1),'IN') returning *`,
        )
        await run('authenticated', EDITOR, upsert('Quokka lantern'))
        await run('authenticated', EDITOR, upsert('Quokka lantern two'))
        await run(
          'authenticated',
          EDITOR,
          `insert into public.media_assets(content_id,kind,language,url,mime,label) values (${id},'image','en','/m.png','image/png','m')`,
        )
        expect(
          await changed(
            'authenticated',
            EDITOR,
            `delete from public.media_assets where content_id = ${id}`,
          ),
        ).toBe(1)
        for (const patch of [
          "thumbnail_url = '/u.svg'",
          'age_min = 4',
          'age_max = 9',
          "country_code = 'JP'",
          'category_id = null',
          'featured = true',
          "status = 'review'",
          "status = 'published'",
        ])
          expect(
            await changed(
              'authenticated',
              EDITOR,
              `update public.content_items set ${patch} where slug = '${SLUG}'`,
            ),
            patch,
          ).toBe(1)
        // the search index was refreshed by the trigger running as the editor
        expect(
          await rows(
            'anon',
            null,
            "select slug from public.search_content(q => 'quokka lantern two')",
          ),
        ).toEqual([{ slug: SLUG }])
      })
      it('cannot skip the workflow or change server-managed columns', async () => {
        for (const sql of [
          "insert into public.content_items(slug,content_type,original_language,status) values ('s1','story','en','review')",
          "insert into public.content_items(slug,content_type,original_language,featured) values ('s2','story','en',true)",
          "update public.content_items set slug = 'renamed'",
          'update public.content_items set published_at = now()',
          'update public.content_items set is_sample = false',
          'update public.content_items set created_by = null',
          'delete from public.content_translations',
          "update public.media_assets set url = '/y.png'",
          'truncate public.content_items cascade',
        ])
          await denied('authenticated', EDITOR, sql)
      })
      it.each([
        'languages',
        'countries',
        'cultures',
        'categories',
        'topics',
        'content_topics',
        'user_roles',
      ])('has no API write access to %s, even as an admin', async (table) => {
        await denied(
          'authenticated',
          ADMIN,
          `insert into public.${table} default values`,
        )
        await denied('authenticated', ADMIN, `delete from public.${table}`)
      })
      it('cannot escalate roles', async () => {
        await denied(
          'authenticated',
          EDITOR,
          `update public.user_roles set role = 'admin' where user_id = '${EDITOR}'`,
        )
        await denied(
          'authenticated',
          A,
          `insert into public.user_roles values ('${A}','admin')`,
        )
        expect(
          await rows(
            'authenticated',
            EDITOR,
            'select role from public.user_roles',
          ),
        ).toEqual([{ role: 'editor' }])
      })
      it('lets no staff member delete an item through the API', async () => {
        const del = `delete from public.content_items where slug = '${SLUG}'`
        for (const staff of [EDITOR, ADMIN])
          await denied('authenticated', staff, del)
        await db.exec(del) // the owner can, in the SQL editor
        expect(
          await asOwner(
            "select * from public.content_translations where title like 'Quokka%'",
          ),
        ).toEqual([])
      })
      it('keeps the media bucket staff-write and public-read', async () => {
        const put =
          "insert into storage.objects(bucket_id, name) values ('media','a.png')"
        await run('authenticated', EDITOR, put)
        await blockedByRls('authenticated', A, put)
        await expect(run('anon', null, put)).rejects.toThrow()
        expect(
          await rows('anon', null, 'select name from storage.objects'),
        ).toEqual([{ name: 'a.png' }])
      })
    })

    describe('server roles', () => {
      it.each(ALL_TABLES.filter((t) => t !== 'subscriptions'))(
        'service_role has no access to %s',
        async (table) => {
          await denied('service_role', null, `select * from public.${table}`)
        },
      )
      it('sign-up and account deletion still work for the auth service', async () => {
        await db.exec(`do $$ begin
            if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
          end $$;
          grant usage on schema auth to supabase_auth_admin;
          grant select, insert, delete on auth.users to supabase_auth_admin;`)
        const U = '00000000-0000-0000-0000-0000000000ff'
        await run(
          'supabase_auth_admin',
          null,
          `insert into auth.users(id) values ('${U}')`,
        )
        expect(
          await asOwner(
            `select language from public.parents where id = '${U}'`,
          ),
        ).toEqual([{ language: 'en' }])
        await db.exec(`insert into public.children(parent_id, nickname, age_range) values ('${U}','Gone','4-6');
          insert into public.user_roles values ('${U}','editor');`)
        await run(
          'supabase_auth_admin',
          null,
          `delete from auth.users where id = '${U}'`,
        )
        for (const sql of [
          `select 1 from public.parents where id = '${U}'`,
          `select 1 from public.children where parent_id = '${U}'`,
          `select 1 from public.user_roles where user_id = '${U}'`,
        ])
          expect(await asOwner(sql), sql).toEqual([])
      })
    })
  },
)

describe('applying SEC-8 to a database that already has data', () => {
  it('changes no policy and no row, tightens privileges, and can be re-run', async () => {
    const db = await createDb({ stopBefore: GRANTS, storage: true })
    await addPeople(db)
    const counts = async () =>
      (
        await db.query(
          `select (select count(*) from public.content_items) items, (select count(*) from public.parents) parents,
                  (select count(*) from public.children) children, (select count(*) from public.user_roles) roles`,
        )
      ).rows
    const before = { policies: await policies(db), counts: await counts() }
    expect((await tablePrivileges(db, 'anon')).children).toContain('TRUNCATE')

    // the grant files only: the subscriptions migration (a later, separate change) adds a policy by design
    const pending = migrationFiles().filter(
      (f) => f >= GRANTS && f < SUBSCRIPTIONS,
    )
    for (const file of pending) await applyMigration(db, file)
    // running the grant files again, in order, lands in the same place
    for (const file of pending) await applyMigration(db, file)

    expect(await policies(db)).toEqual(before.policies)
    expect(await counts()).toEqual(before.counts)
    for (const role of API_ROLES)
      expect(await tablePrivileges(db, role)).toEqual(
        withoutSubscriptions(EXPECTED[role]!),
      )
    await db.close()
  })
})
