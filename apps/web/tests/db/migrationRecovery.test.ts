import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { applyMigration, createDb, migrationFiles } from './harness'

// OPS-5: the per-migration statements of docs/rollback-and-recovery.md, checked against the database.
const doc = readFileSync(
  resolve(__dirname, '../../../../docs/rollback-and-recovery.md'),
  'utf8',
)

const full = () => createDb({ seed: false, storage: true })
const state = async (db: PGlite) =>
  (
    await db.query(
      `select c.relname, coalesce(c.relacl::text,'') acl,
              coalesce((select string_agg(a.attname || coalesce(a.attacl::text,''), ',' order by a.attnum)
                        from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped),'') cols,
              coalesce((select string_agg(pg_get_constraintdef(k.oid), ',' order by k.conname)
                        from pg_constraint k where k.conrelid = c.oid),'') constraints
         from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`,
    )
  ).rows

/** What happens when one file is run again on a database that has all of them. */
const EXPECTED: Record<string, 'fails' | 'no change' | 'changes privileges'> = {
  '20261007120000_parent_child.sql': 'fails',
  '20261125100000_wonderiva_catalogue.sql': 'fails',
  '20261125110000_media_storage.sql': 'fails',
  '20261125120000_hardening.sql': 'fails',
  '20261126100000_age_bands.sql': 'no change',
  '20261127100000_explicit_grants.sql': 'changes privileges',
  '20261127110000_backfill_parents.sql': 'no change',
  '20261127120000_grant_cleanup_and_translation_time.sql': 'no change',
  '20261127130000_language_choice.sql': 'no change',
  '20261219100000_subscriptions.sql': 'no change',
}

describe('running a migration again', () => {
  it('covers every migration file, and the document names each', () => {
    expect(Object.keys(EXPECTED)).toEqual(migrationFiles())
    for (const file of migrationFiles()) expect(doc, file).toContain(file)
  })
  it.each(Object.entries(EXPECTED))('%s: %s', async (file, outcome) => {
    const db = await full()
    const before = await state(db)
    if (outcome === 'fails') {
      await expect(applyMigration(db, file)).rejects.toThrow(/already exists/)
      expect(await state(db)).toEqual(before) // the file is applied as a whole or not at all
    } else {
      await applyMigration(db, file)
      if (outcome === 'no change') expect(await state(db)).toEqual(before)
      else {
        expect(await state(db)).not.toEqual(before)
        // 8 narrows them again, and 10 gives the subscriptions table its two grants back (6 clears every table)
        await applyMigration(
          db,
          '20261127120000_grant_cleanup_and_translation_time.sql',
        )
        await applyMigration(db, '20261219100000_subscriptions.sql')
        expect(await state(db)).toEqual(before)
      }
    }
    await db.close()
  })
})

// L-4: a restored database must end with the intended privileges after the documented re-run.
describe('privileges after a restore', () => {
  const privileges = async (db: PGlite) =>
    (
      await db.query(
        `select r.role, p.proname object, has_function_privilege(r.role, p.oid, 'execute') held
           from (values ('anon'), ('authenticated'), ('service_role')) r(role), pg_proc p
          where p.pronamespace = 'public'::regnamespace
            and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
         union all
         select r.role, c.relname || '.' || a.attname || ' ' || k.kind,
                has_column_privilege(r.role, c.oid, a.attnum, k.kind)
           from (values ('anon'), ('authenticated'), ('service_role')) r(role),
                (values ('SELECT'), ('INSERT'), ('UPDATE')) k(kind),
                pg_class c join pg_attribute a on a.attrelid = c.oid
          where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0
            and not a.attisdropped
         order by 1, 2`,
      )
    ).rows

  it('equal those of a fresh project, and recorded choices are kept', async () => {
    const step = /run migrations ([\d, and then]+?) again/.exec(doc)?.[1]
    const numbers = step?.match(/\d+/g)?.map(Number) ?? []
    expect(numbers.length).toBeGreaterThan(0)
    const fresh = await createDb({ seed: false })
    const db = await createDb({ seed: false })
    const U = '00000000-0000-0000-0000-00000000000a'
    await db.exec(`insert into auth.users(id) values ('${U}');
      update public.parents set language = 'ta' where id = '${U}';
      grant execute on all functions in schema public to anon, authenticated, service_role;
      grant all on all tables in schema public to anon, authenticated, service_role;`)
    const choice = () =>
      db.query('select language, language_selected_at from public.parents')
    const before = (await choice()).rows
    for (const n of numbers) await applyMigration(db, migrationFiles()[n - 1]!)
    expect(await privileges(db)).toEqual(await privileges(fresh))
    expect((await choice()).rows).toEqual(before)
    await db.close()
    await fresh.close()
  })
})

describe('putting rows back into a database that already has the triggers', () => {
  const U = '00000000-0000-0000-0000-00000000000a'

  it('creating the account first makes a default parents row', async () => {
    const db = await createDb({ seed: false })
    await db.exec(`insert into auth.users(id) values ('${U}')`)
    await expect(
      db.exec(`insert into public.parents(id, language) values ('${U}', 'ta')`),
    ).rejects.toThrow(/duplicate key/)
    await db.close()
  })
  it('refuses a published item before its translations exist, and replaces its edit time', async () => {
    const db = await createDb({ seed: false })
    await db.exec(
      "insert into public.languages(code, name_native, name_en) values ('en','English','English')",
    )
    await expect(
      db.exec(`insert into public.content_items(slug, content_type, original_language, status, published_at, thumbnail_url)
               values ('back', 'story', 'en', 'published', now(), '/t.svg')`),
    ).rejects.toThrow(/without complete English translation/)
    await db.exec(`insert into public.content_items(slug, content_type, original_language, updated_at)
                   values ('draft', 'story', 'en', '2020-01-01')`)
    expect(
      (
        await db.query(
          "select updated_at < '2021-01-01' kept from public.content_items",
        )
      ).rows,
    ).toEqual([{ kept: false }])
    await db.close()
  })
})
