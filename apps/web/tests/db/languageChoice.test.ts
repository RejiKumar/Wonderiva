import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import {
  applyMigration,
  as,
  createDb,
  type DefaultPrivileges,
  type Role,
} from './harness'

// ACC-10 / D5: a chosen interface language can be told apart from the column default, and no existing value
// is changed to achieve it (migration 20261127130000).
const CHOICE = '20261127130000_language_choice.sql'
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
const C = '00000000-0000-0000-0000-00000000000c'

interface Row {
  id: string
  language: string
  language_selected_at: string | null
}

const asOwner = async <T>(db: PGlite, sql: string) =>
  (await db.query<T>(sql)).rows

const run = <T>(db: PGlite, role: Role, user: string | null, sql: string) =>
  as(db, role, user, () => db.query<T>(sql))

const row = async (db: PGlite, id: string) =>
  (
    await asOwner<Row>(
      db,
      `select id, language, language_selected_at from public.parents where id = '${id}'`,
    )
  )[0]!

const choose = (db: PGlite, id: string, language: string) =>
  run(
    db,
    'authenticated',
    id,
    `update public.parents set language = '${language}' where id = '${id}'`,
  )

const policies = (db: PGlite) =>
  asOwner(
    db,
    'select schemaname, tablename, policyname, cmd, roles::text, qual, with_check from pg_policies order by 1,2,3',
  )

/** Every table, column and function privilege an API role holds, in order. */
const privileges = async (db: PGlite) =>
  (
    await asOwner<{ p: string }>(
      db,
      `select r.role || ' ' || k.kind || ' ' || c.relname || '.' || a.attname p
         from (values ('anon'), ('authenticated'), ('service_role')) r(role),
              (values ('SELECT'), ('INSERT'), ('UPDATE'), ('REFERENCES')) k(kind),
              pg_class c join pg_attribute a on a.attrelid = c.oid
        where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0
          and not a.attisdropped and has_column_privilege(r.role, c.oid, a.attnum, k.kind)
       union all
       select r.role || ' EXECUTE ' || p.proname
         from (values ('anon'), ('authenticated'), ('service_role')) r(role), pg_proc p
        where p.pronamespace = 'public'::regnamespace
          and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
          and has_function_privilege(r.role, p.oid, 'execute')
       order by 1`,
    )
  ).map((r) => r.p)

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'a fresh project with the selection marker (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    beforeAll(async () => {
      db = await createDb({ seed: false, defaultPrivileges })
      await db.exec(`insert into auth.users(id) values ('${A}'),('${B}')`)
    })
    afterAll(async () => {
      await db.close()
    })

    it('gives a new account the default value and no recorded choice', async () => {
      expect(await row(db, A)).toEqual({
        id: A,
        language: 'en',
        language_selected_at: null,
      })
    })
    it('records choosing English, although the value does not change', async () => {
      await choose(db, A, 'en')
      expect((await row(db, A)).language_selected_at).not.toBeNull()
    })
    it('records choosing another language', async () => {
      await choose(db, A, 'ta')
      expect(await row(db, A)).toMatchObject({ language: 'ta' })
      expect((await row(db, A)).language_selected_at).not.toBeNull()
    })
    it('lets a parent read their own marker and no other row', async () => {
      const seen = await run<Row>(
        db,
        'authenticated',
        A,
        'select id, language, language_selected_at from public.parents',
      )
      expect(seen.rows.map((r) => r.id)).toEqual([A])
      expect(seen.rows[0]!.language_selected_at).not.toBeNull()
    })
    it.each([
      'update public.parents set language_selected_at = now()',
      'update public.parents set language_selected_at = null',
      "update public.parents set language = 'fr', language_selected_at = null",
    ])('does not let an API role write the marker: %s', async (sql) => {
      await expect(run(db, 'authenticated', A, sql)).rejects.toThrow(
        /permission denied/,
      )
    })
    it('neither changes nor marks another parent’s row', async () => {
      const result = await run(
        db,
        'authenticated',
        A,
        `update public.parents set language = 'fr' where id = '${B}'`,
      )
      expect(result.affectedRows).toBe(0)
      expect(await row(db, B)).toEqual({
        id: B,
        language: 'en',
        language_selected_at: null,
      })
    })
    it.each<Role>(['anon', 'service_role'])(
      '%s can neither read nor write it',
      async (role) => {
        await expect(
          run(
            db,
            role,
            null,
            'select language_selected_at from public.parents',
          ),
        ).rejects.toThrow(/permission denied/)
        await expect(
          run(db, role, null, "update public.parents set language = 'ml'"),
        ).rejects.toThrow(/permission denied/)
      },
    )
    it('grants no one the trigger function', async () => {
      for (const role of ['public', 'anon', 'authenticated', 'service_role'])
        expect(
          await asOwner(
            db,
            `select has_function_privilege('${role}', 'public.parents_language_selected()', 'execute') ok`,
          ),
        ).toEqual([{ ok: false }])
    })
  },
)

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'upgrading a database at migration 8 (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    let before: { parents: unknown[]; children: unknown[] }
    let guard: { policies: unknown[]; privileges: string[] }
    const everyParent = () =>
      asOwner(
        db,
        'select id, language, created_at from public.parents order by id',
      )

    beforeAll(async () => {
      db = await createDb({
        seed: false,
        defaultPrivileges,
        stopBefore: CHOICE,
      })
      await db.exec(
        `insert into auth.users(id) values ('${A}'),('${B}'),('${C}')`,
      )
      await choose(db, A, 'ta') // chosen before the marker existed
      await choose(db, B, 'en') // the same: indistinguishable from the default
      await db.exec(
        `insert into public.children(parent_id, nickname, age_range) values ('${A}','Mila','4-6')`,
      )
      before = {
        parents: await everyParent(),
        children: await asOwner(db, 'select * from public.children'),
      }
      guard = { policies: await policies(db), privileges: await privileges(db) }
      await applyMigration(db, CHOICE)
    })
    afterAll(async () => {
      await db.close()
    })

    it('changes no existing value and invents no choice', async () => {
      expect(await everyParent()).toEqual(before.parents)
      expect(await asOwner(db, 'select * from public.children')).toEqual(
        before.children,
      )
      expect(
        await asOwner(
          db,
          'select count(*)::int n from public.parents where language_selected_at is not null',
        ),
      ).toEqual([{ n: 0 }])
    })
    it('changes no policy, and adds only the right to read the new column', async () => {
      expect(await policies(db)).toEqual(guard.policies)
      const now = await privileges(db)
      expect(guard.privileges.filter((p) => !now.includes(p))).toEqual([])
      expect(now.filter((p) => !guard.privileges.includes(p))).toEqual([
        'authenticated SELECT parents.language_selected_at',
      ])
    })
    it('keeps a recorded choice when run again', async () => {
      await choose(db, C, 'en')
      const marked = await row(db, C)
      await applyMigration(db, CHOICE)
      expect(await row(db, C)).toEqual(marked)
      expect((await row(db, B)).language_selected_at).toBeNull()
      await choose(db, B, 'en') // choosing again records it
      expect((await row(db, B)).language_selected_at).not.toBeNull()
      expect(
        await asOwner(
          db,
          "select count(*)::int n from pg_trigger where tgname = 'parents_language_selected' and not tgisinternal",
        ),
      ).toEqual([{ n: 1 }])
    })
    // The statements in docs/deployment.md "Language choice migration".
    it('can be rolled back without losing a preference, and applied again', async () => {
      const values = await everyParent()
      await db.exec(`drop trigger parents_language_selected on public.parents;
        drop function public.parents_language_selected();
        alter table public.parents drop column language_selected_at;`)
      expect(await everyParent()).toEqual(values)
      await choose(db, C, 'ml') // the app as it was can still save
      await applyMigration(db, CHOICE)
      expect(await row(db, C)).toEqual({
        id: C,
        language: 'ml',
        language_selected_at: null,
      })
    })
  },
)
