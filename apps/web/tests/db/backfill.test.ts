import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import {
  applyMigration,
  as,
  createDb,
  migrationFiles,
  type DefaultPrivileges,
} from './harness'

// ACC-8: an account that existed before the first migration gets the parents row sign-up would have made.
const BACKFILL = '20261127110000_backfill_parents.sql'
const GRANTS = '20261127100000_explicit_grants.sql'
const EARLY = '00000000-0000-0000-0000-000000000101' // exists before any migration
const EARLY2 = '00000000-0000-0000-0000-000000000102' // exists before any migration
const GONE = '00000000-0000-0000-0000-000000000103' // soft-deleted before any migration
const LATER = '00000000-0000-0000-0000-000000000104' // signs up after migration 1

/** A project that already has accounts, migrated up to (not including) `stopBefore`. */
async function projectWithAccounts(
  defaultPrivileges: DefaultPrivileges,
  stopBefore: string,
) {
  const [first] = migrationFiles()
  const db = await createDb({
    seed: false,
    stopBefore: first,
    defaultPrivileges,
  })
  // hosted Auth marks removed accounts with deleted_at; the local stand-in lacks the column
  await db.exec(`alter table auth.users add column deleted_at timestamptz;
    insert into auth.users(id) values ('${EARLY}'),('${EARLY2}');
    insert into auth.users(id, deleted_at) values ('${GONE}', now());`)
  for (const file of migrationFiles()) {
    if (file >= stopBefore) break
    await applyMigration(db, file)
    if (file === first)
      await db.exec(`insert into auth.users(id) values ('${LATER}');
        insert into public.children(parent_id, nickname, age_range) values ('${LATER}','Kept','4-5');`)
  }
  return db
}

const rows = async (db: PGlite, sql: string) =>
  (await db.query<Record<string, unknown>>(sql)).rows
const asParent = (db: PGlite, uid: string, sql: string) =>
  as(db, 'authenticated', uid, () => db.query<Record<string, unknown>>(sql))
const addChild = (uid: string, name: string, parent = uid) =>
  `insert into public.children(parent_id, nickname, age_range) values ('${parent}','${name}','4-6')`
const policies = (db: PGlite) =>
  rows(
    db,
    'select schemaname, tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies order by 1,2,3',
  )
const privileges = (db: PGlite) =>
  rows(
    db,
    `select c.relname, coalesce(c.relacl::text,'') acl, c.relrowsecurity,
            coalesce((select string_agg(a.attname || '=' || a.attacl::text, ',' order by a.attnum)
                      from pg_attribute a where a.attrelid = c.oid and a.attacl is not null),'') cols
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
     union all
     select p.oid::regprocedure::text, coalesce(p.proacl::text,''), p.prosecdef, ''
       from pg_proc p where p.pronamespace = 'public'::regnamespace
     order by 1`,
  )

describe('the defect: an account older than migration 1', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await projectWithAccounts('revoked', BACKFILL)
  })
  afterAll(async () => {
    await db.close()
  })

  it('has no parents row, while later accounts do', async () => {
    expect(await rows(db, 'select id from public.parents')).toEqual([
      { id: LATER },
    ])
  })
  it('cannot add a child profile, and a language change affects nothing', async () => {
    await expect(asParent(db, EARLY, addChild(EARLY, 'Ant'))).rejects.toThrow(
      /children_parent_id_fkey/,
    )
    const r = await asParent(
      db,
      EARLY,
      "update public.parents set language='fr'",
    )
    expect(r.affectedRows).toBe(0)
  })
  it('is a missing row, not a privilege or RLS refusal: the table owner is refused too', async () => {
    await expect(db.exec(addChild(EARLY, 'Ant'))).rejects.toThrow(
      /children_parent_id_fkey/,
    )
  })
})

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'upgrading a database at migration 6 (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    let before: { parents: unknown[]; children: unknown[] }
    let guard: { policies: unknown[]; privileges: unknown[] }

    beforeAll(async () => {
      db = await projectWithAccounts(defaultPrivileges, BACKFILL)
      await db.exec(
        `update public.parents set language = 'ta' where id = '${LATER}'`,
      )
      before = {
        parents: await rows(db, 'select * from public.parents order by id'),
        children: await rows(db, 'select * from public.children order by id'),
      }
      guard = { policies: await policies(db), privileges: await privileges(db) }
      await applyMigration(db, BACKFILL)
    })
    afterAll(async () => {
      await db.close()
    })

    it('creates exactly the missing rows, skipping soft-deleted accounts', async () => {
      expect(
        await rows(db, 'select id, language from public.parents order by id'),
      ).toEqual([
        { id: EARLY, language: 'en' },
        { id: EARLY2, language: 'en' },
        { id: LATER, language: 'ta' },
      ])
    })
    it('keeps existing rows byte for byte', async () => {
      expect(
        await rows(db, `select * from public.parents where id = '${LATER}'`),
      ).toEqual(before.parents)
      expect(
        await rows(db, 'select * from public.children order by id'),
      ).toEqual(before.children)
    })
    it('changes no policy, RLS setting, privilege or function', async () => {
      expect(await policies(db)).toEqual(guard.policies)
      expect(await privileges(db)).toEqual(guard.privileges)
    })
    it('lets the older account manage its own profile and language', async () => {
      await asParent(db, EARLY, addChild(EARLY, 'Ant'))
      const r = await asParent(
        db,
        EARLY,
        "update public.parents set language='fr'",
      )
      expect(r.affectedRows).toBe(1)
      expect(
        (await asParent(db, EARLY, 'select nickname from public.children'))
          .rows,
      ).toEqual([{ nickname: 'Ant' }])
    })
    it('keeps older accounts apart from each other', async () => {
      await asParent(db, EARLY2, addChild(EARLY2, 'Bee'))
      expect(
        (await asParent(db, EARLY2, 'select id from public.parents')).rows,
      ).toEqual([{ id: EARLY2 }])
      expect(
        (
          await asParent(
            db,
            EARLY2,
            `select * from public.children where parent_id in ('${EARLY}','${LATER}')`,
          )
        ).rows,
      ).toEqual([])
      await expect(
        asParent(db, EARLY2, addChild(EARLY2, 'Evil', EARLY)),
      ).rejects.toThrow(/row-level security/)
      for (const sql of [
        `delete from public.children where parent_id = '${EARLY}'`,
        `update public.parents set language = 'ar' where id = '${EARLY}'`,
      ])
        expect((await asParent(db, EARLY2, sql)).affectedRows, sql).toBe(0)
    })
    it('still refuses anonymous visitors and API inserts into parents', async () => {
      for (const table of ['parents', 'children'])
        await expect(
          as(db, 'anon', null, () => db.query(`select * from public.${table}`)),
        ).rejects.toThrow(/permission denied/)
      await expect(
        asParent(db, GONE, `insert into public.parents(id) values ('${GONE}')`),
      ).rejects.toThrow(/permission denied/)
    })
    it('can be run again without changing anything', async () => {
      const snapshot = await rows(
        db,
        'select * from public.parents order by id',
      )
      await applyMigration(db, BACKFILL)
      expect(
        await rows(db, 'select * from public.parents order by id'),
      ).toEqual(snapshot)
    })
    it('removes the row again when the account is deleted', async () => {
      await db.exec(`delete from auth.users where id = '${EARLY}'`)
      expect(
        await rows(db, `select 1 from public.parents where id = '${EARLY}'`),
      ).toEqual([])
      expect(
        await rows(
          db,
          `select 1 from public.children where parent_id = '${EARLY}'`,
        ),
      ).toEqual([])
    })
  },
)

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'one run of every migration on a project that already has accounts (%s)',
  (defaultPrivileges) => {
    it('gives every live account a usable parents row', async () => {
      const [first] = migrationFiles()
      const db = await createDb({
        seed: false,
        stopBefore: first,
        defaultPrivileges,
      })
      await db.exec(`alter table auth.users add column deleted_at timestamptz;
        insert into auth.users(id) values ('${EARLY}'),('${EARLY2}');
        insert into auth.users(id, deleted_at) values ('${GONE}', now());`)
      for (const file of migrationFiles()) await applyMigration(db, file)
      expect(
        await rows(db, 'select id from public.parents order by id'),
      ).toEqual([{ id: EARLY }, { id: EARLY2 }])
      await asParent(db, EARLY, addChild(EARLY, 'Ant'))
      expect(
        (await asParent(db, EARLY2, 'select * from public.children')).rows,
      ).toEqual([])
      // new sign-ups still go through the trigger
      await db.exec(`insert into auth.users(id) values ('${LATER}')`)
      expect(await rows(db, 'select id from public.parents')).toHaveLength(3)
      await db.close()
    })
  },
)

describe('a fresh project through every migration', () => {
  it('has one parents row per sign-up and nothing to backfill', async () => {
    const db = await createDb({ defaultPrivileges: 'revoked' })
    expect(await rows(db, 'select id from public.parents')).toEqual([])
    await db.exec(`insert into auth.users(id) values ('${LATER}')`)
    await applyMigration(db, BACKFILL)
    expect(await rows(db, 'select id from public.parents')).toEqual([
      { id: LATER },
    ])
    expect(migrationFiles().indexOf(BACKFILL)).toBe(
      migrationFiles().indexOf(GRANTS) + 1,
    )
    await db.close()
  })
})
