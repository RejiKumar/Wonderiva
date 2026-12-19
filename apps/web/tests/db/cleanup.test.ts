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

// Migration 20261127120000 (SEC-8, CAT-1): three API privileges removed; the database keeps translation times.
const CLEANUP = '20261127120000_grant_cleanup_and_translation_time.sql'
const GRANTS = '20261127100000_explicit_grants.sql'
const A = '00000000-0000-0000-0000-00000000020a'
const B = '00000000-0000-0000-0000-00000000020b'
const EDITOR = '00000000-0000-0000-0000-0000000002e1'
const ADMIN = '00000000-0000-0000-0000-0000000002a1'
const LONG_AGO = '2000-01-01 00:00:00+00'

const REMOVED = [
  'authenticated DELETE public.content_items',
  'authenticated SELECT public.languages',
  'authenticated UPDATE public.content_translations.updated_at',
]

/** Every table, column and function privilege of the API roles, one line each. */
async function privileges(db: PGlite) {
  const r = await db.query<{ p: string }>(`
    with roles(role) as (values ('public'),('anon'),('authenticated'),('service_role'))
    select r.role || ' ' || p.priv || ' public.' || c.relname p from pg_class c cross join roles r
      cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p(priv)
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege(r.role, c.oid, p.priv)
    union all
    select r.role || ' ' || p.priv || ' public.' || c.relname || '.' || a.attname from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped cross join roles r
      cross join unnest(array['SELECT','INSERT','UPDATE','REFERENCES']) p(priv)
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
        and not has_table_privilege(r.role, c.oid, p.priv) and has_column_privilege(r.role, c.oid, a.attnum, p.priv)
    union all
    select r.role || ' EXECUTE ' || p.oid::regprocedure::text from pg_proc p cross join roles r
      where p.pronamespace = 'public'::regnamespace
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
        and has_function_privilege(r.role, p.oid, 'execute')
    order by 1`)
  return r.rows.map((x) => x.p)
}
const policies = async (db: PGlite) =>
  (
    await db.query(
      'select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies order by 1,2,3',
    )
  ).rows
const everyRow = async (db: PGlite) => {
  const out: Record<string, unknown> = {}
  const tables = await db.query<{ t: string }>(
    "select schemaname || '.' || tablename t from pg_tables where schemaname in ('public','auth','storage') order by 1",
  )
  for (const { t } of tables.rows)
    out[t] = (
      await db.query(`select to_jsonb(x)::text j from ${t} x order by 1`)
    ).rows
  return out
}

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'upgrading a database at migration 7 (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    let before: {
      privileges: string[]
      policies: unknown[]
      rows: Record<string, unknown>
    }
    beforeAll(async () => {
      db = await createDb({
        defaultPrivileges,
        storage: true,
        stopBefore: CLEANUP,
      })
      await db.exec(`insert into auth.users(id) values ('${A}'),('${B}'),('${EDITOR}'),('${ADMIN}');
        insert into public.user_roles values ('${EDITOR}','editor'),('${ADMIN}','admin');
        insert into public.children(parent_id, nickname, age_range) values ('${B}','Bee','4-6');
        insert into public.content_items(slug,content_type,original_language,thumbnail_url) values ('clock','story','en','/t.svg');`)
      before = {
        privileges: await privileges(db),
        policies: await policies(db),
        rows: await everyRow(db),
      }
      await applyMigration(db, CLEANUP)
    })
    afterAll(async () => {
      await db.close()
    })

    const run = (role: Role, uid: string | null, sql: string) =>
      as(db, role, uid, () => db.query<Record<string, unknown>>(sql))
    const denied = (role: Role, uid: string | null, sql: string) =>
      expect(run(role, uid, sql), sql).rejects.toThrow(/permission denied/)
    const owner = async (sql: string) =>
      (await db.query<Record<string, unknown>>(sql)).rows

    describe('what the migration changes', () => {
      it('changes no row and no policy', async () => {
        expect(await everyRow(db)).toEqual(before.rows)
        expect(await policies(db)).toEqual(before.policies)
        expect(before.policies).toHaveLength(31)
      })
      it('removes exactly three privileges and adds none', async () => {
        const now = await privileges(db)
        expect(before.privileges.filter((p) => !now.includes(p))).toEqual(
          REMOVED,
        )
        expect(now.filter((p) => !before.privileges.includes(p))).toEqual([])
      })
      it('keeps RLS on all twelve tables', async () => {
        expect(
          await owner(
            "select count(*)::int total, count(*) filter (where relrowsecurity)::int enabled from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'",
          ),
        ).toEqual([{ total: 12, enabled: 12 }])
      })
      it('adds a trigger function that runs as the caller and that no API role can call', async () => {
        expect(
          await owner(
            "select prosecdef, proconfig from pg_proc where oid = 'public.content_translations_touch()'::regprocedure",
          ),
        ).toEqual([{ prosecdef: false, proconfig: ['search_path=""'] }])
        for (const role of ['public', 'anon', 'authenticated', 'service_role'])
          expect(
            await owner(
              `select has_function_privilege('${role}', 'public.content_translations_touch()', 'execute') ok`,
            ),
          ).toEqual([{ ok: false }])
      })
    })

    describe('language registry', () => {
      it('stays readable by anonymous visitors, for the staging smoke check', async () => {
        expect(
          (await run('anon', null, 'select code from public.languages')).rows,
        ).toHaveLength(9)
      })
      it.each([
        ['a parent', A],
        ['an editor', EDITOR],
        ['an admin', ADMIN],
      ])('is no longer readable by %s', async (_who, uid) => {
        await denied('authenticated', uid, 'select * from public.languages')
      })
    })

    describe('content deletion', () => {
      it.each([
        ['an editor', EDITOR],
        ['an admin', ADMIN],
      ])('is refused to %s through the API', async (_who, uid) => {
        await denied(
          'authenticated',
          uid,
          "delete from public.content_items where slug = 'clock'",
        )
      })
      it('is replaced by archiving, with deletion left to the owner', async () => {
        await db.exec(
          "insert into public.content_items(slug,content_type,original_language) values ('retire','story','en')",
        )
        await db.exec(
          "insert into public.content_translations(content_id,language,title) select id,'en','Old' from public.content_items where slug='retire'",
        )
        expect(
          (
            await run(
              'authenticated',
              EDITOR,
              "update public.content_items set status = 'archived' where slug = 'retire'",
            )
          ).affectedRows,
        ).toBe(1)
        expect(
          (
            await run(
              'anon',
              null,
              "select 1 from public.content_items where slug = 'retire'",
            )
          ).rows,
        ).toEqual([])
        await db.exec("delete from public.content_items where slug = 'retire'")
        expect(
          await owner(
            "select 1 from public.content_translations where title = 'Old'",
          ),
        ).toEqual([])
      })
    })

    describe('translation timestamp', () => {
      const item = "(select id from public.content_items where slug = 'clock')"
      const where = `content_id = ${item} and language = 'en'`
      // The shape the deployed app sends: every payload column is updated, the timestamp is not among them.
      const save = (title: string, extra = '') =>
        run(
          'authenticated',
          EDITOR,
          `insert into public.content_translations(content_id,language,title,description,body,status)
             values (${item},'en','${title}','d','{"pages":[]}','draft')
           on conflict (content_id, language) do update set content_id = excluded.content_id,
             language = excluded.language, title = excluded.title, description = excluded.description,
             body = excluded.body, status = excluded.status${extra}`,
        )
      const row = async () =>
        (
          await owner(
            `select title, description, body, status, updated_at > now() - interval '1 minute' as recent,
                    updated_at::text as at from public.content_translations where ${where}`,
          )
        )[0]!
      /** The owner can set a time by hand: only content changes are stamped. */
      const age = () =>
        db.exec(
          `update public.content_translations set updated_at = '${LONG_AGO}' where ${where}`,
        )

      beforeAll(async () => {
        await save('First')
      })

      it('is set by the database on a new translation', async () => {
        expect((await row()).recent).toBe(true)
      })
      it.each([
        ['title', "title = 'Changed'"],
        ['description', "description = 'Changed'"],
        ['body', `body = '{"pages":[{"text":"x"}]}'`],
        ['status', "status = 'complete'"],
      ])('moves when an editor changes the %s', async (_field, change) => {
        await age()
        expect((await row()).at).toBe(LONG_AGO)
        await run(
          'authenticated',
          EDITOR,
          `update public.content_translations set ${change} where ${where}`,
        )
        expect((await row()).recent).toBe(true)
      })
      it("moves on the app's save, keeping every field it sent", async () => {
        await age()
        await save('Saved by the app')
        expect(await row()).toMatchObject({
          title: 'Saved by the app',
          description: 'd',
          body: { pages: [] },
          status: 'draft',
          recent: true,
        })
      })
      it('does not move when a save changes nothing', async () => {
        await save('Same')
        await age()
        await save('Same')
        expect((await row()).at).toBe(LONG_AGO)
      })
      it('cannot be written by a client, on insert or update', async () => {
        for (const uid of [EDITOR, ADMIN, A]) {
          await denied(
            'authenticated',
            uid,
            `update public.content_translations set updated_at = '${LONG_AGO}' where ${where}`,
          )
          await denied(
            'authenticated',
            uid,
            `insert into public.content_translations(content_id,language,title,updated_at) values (${item},'ta','x','${LONG_AGO}')`,
          )
        }
        await expect(
          save('Sneaky', ", updated_at = '2001-01-01'"),
        ).rejects.toThrow(/permission denied/)
        await denied(
          'anon',
          null,
          'update public.content_translations set updated_at = now()',
        )
      })
      it('still refreshes the search index', async () => {
        await run(
          'authenticated',
          EDITOR,
          `update public.content_translations set title = 'Quillwort', status = 'complete' where ${where}`,
        )
        expect(
          await owner(
            "select 1 from public.content_items where slug = 'clock' and search_text like '%quillwort%'",
          ),
        ).toHaveLength(1)
      })
      it('leaves row-level security in charge of who may edit', async () => {
        await age()
        expect(
          (
            await run(
              'authenticated',
              A,
              `update public.content_translations set title = 'hijack' where ${where}`,
            )
          ).affectedRows,
        ).toBe(0)
        expect((await row()).at).toBe(LONG_AGO)
      })
    })

    describe('private data and CMS limits', () => {
      it('keeps parents apart and anonymous visitors out', async () => {
        expect(
          (await run('authenticated', A, 'select id from public.parents')).rows,
        ).toEqual([{ id: A }])
        expect(
          (await run('authenticated', A, 'select * from public.children')).rows,
        ).toEqual([])
        expect(
          (await run('authenticated', A, 'delete from public.children'))
            .affectedRows,
        ).toBe(0)
        for (const table of ['parents', 'children', 'user_roles'])
          await denied('anon', null, `select * from public.${table}`)
      })
      it.each([
        'languages',
        'countries',
        'cultures',
        'categories',
        'topics',
        'content_topics',
        'user_roles',
      ])('grants no write on %s', async (table) => {
        const writes = (await privileges(db)).filter(
          (p) =>
            /^(public|anon|authenticated|service_role) (INSERT|UPDATE|DELETE|TRUNCATE) /.test(
              p,
            ) && new RegExp(`public\\.${table}(\\.|$)`).test(p),
        )
        expect(writes).toEqual([])
      })
    })

    describe('repeat and recovery', () => {
      it('can be run again without changing anything', async () => {
        const snapshot = {
          privileges: await privileges(db),
          rows: await everyRow(db),
        }
        await applyMigration(db, CLEANUP)
        expect(await privileges(db)).toEqual(snapshot.privileges)
        expect(await everyRow(db)).toEqual(snapshot.rows)
      })
      it('must follow migration 6 whenever that one is run again', async () => {
        const good = await privileges(db)
        await applyMigration(db, GRANTS)
        expect((await privileges(db)).filter((p) => !good.includes(p))).toEqual(
          REMOVED,
        )
        await applyMigration(db, CLEANUP)
        expect(await privileges(db)).toEqual(good)
      })
    })
  },
)

describe('a fresh project through every migration', () => {
  it('ends in the cleaned-up state with the trigger in place', async () => {
    const db = await createDb({ defaultPrivileges: 'revoked' })
    expect(migrationFiles()).toHaveLength(10)
    const held = await privileges(db)
    for (const p of REMOVED) expect(held).not.toContain(p)
    expect(held).toContain('anon SELECT public.languages')
    expect(
      (
        await db.query(
          "select 1 from pg_trigger where tgname = 'content_translations_touch' and not tgisinternal",
        )
      ).rows,
    ).toHaveLength(1)
    await db.close()
  })
})
