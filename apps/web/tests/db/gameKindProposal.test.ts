import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, createDb, type DefaultPrivileges } from './harness'

// SD-1 (owner decision 2026-12-09: option A approved, subject to the exact reviewed SQL and rollback).
// The SQL under review is read from docs/staff-games-security-decision.md itself, so the record cannot drift from
// what was verified. It is run only on an in-memory database holding migrations 1 to 9; there is no migration 10
// file yet, and nothing here touches a hosted project.
const record = readFileSync(
  resolve(__dirname, '../../../../docs/staff-games-security-decision.md'),
  'utf8',
)
const sqlBlocks = [...record.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) =>
  m[1]!
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .trim(),
)
const GRANT = sqlBlocks.find((b) => /^grant update \(game_kind\)/i.test(b))!
const ROLLBACK = sqlBlocks.find((b) => /^revoke update \(game_kind\)/i.test(b))!
const AFTER_MIGRATION_9 = '20261127130001' // migrations up to 20261127130000 only
const EDITOR = '00000000-0000-0000-0000-0000000000e1'
const NOBODY = '00000000-0000-0000-0000-0000000000b1'

describe('the SQL text under review', () => {
  it('is exactly one grant and one revoke, on one column, for one role', () => {
    expect(GRANT).toBe(
      'grant update (game_kind) on table public.content_items to authenticated;',
    )
    expect(ROLLBACK).toBe(
      'revoke update (game_kind) on table public.content_items from authenticated;',
    )
  })
})

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'SD-1 proposal on migrations 1 to 9, default privileges %s',
  (baseline) => {
    let db: PGlite
    beforeAll(async () => {
      db = await createDb({
        defaultPrivileges: baseline,
        stopBefore: AFTER_MIGRATION_9,
      })
      await db.exec(`insert into auth.users(id) values ('${EDITOR}'),('${NOBODY}');
        insert into public.user_roles values ('${EDITOR}','editor');
        insert into public.content_items(slug, content_type, original_language, age_min, age_max, thumbnail_url)
        values ('g1','game','en',3,10,'/thumbs/a.svg')`)
    })
    afterAll(async () => {
      await db.close()
    })
    const updatable = async (role: string) =>
      (
        await db.query<{ c: string }>(
          `select c.column_name as c from information_schema.columns c
           where c.table_schema='public' and c.table_name='content_items'
             and has_column_privilege('${role}', 'public.content_items', c.column_name, 'UPDATE')
           order by 1`,
        )
      ).rows.map((r) => r.c)
    const attempt = async (
      role: 'anon' | 'authenticated',
      uid: string | null,
      sql: string,
    ) => {
      try {
        const r = await as(db, role, uid, () => db.query(sql))
        return { rows: r.affectedRows ?? r.rows.length }
      } catch (e) {
        return { error: (e as Error).message }
      }
    }
    const kind = async () =>
      (
        await db.query<{ game_kind: string | null }>(
          `select game_kind from public.content_items where slug='g1'`,
        )
      ).rows[0]!.game_kind
    const set = (value: string, who = EDITOR) =>
      attempt(
        'authenticated',
        who,
        `update public.content_items set game_kind='${value}' where slug='g1'`,
      )

    it('matches the schema and policies the record describes', async () => {
      const col = (
        await db.query<{ data_type: string }>(
          `select data_type from information_schema.columns
           where table_schema='public' and table_name='content_items' and column_name='game_kind'`,
        )
      ).rows[0]!
      expect(col.data_type).toBe('text')
      const check = (
        await db.query<{ def: string }>(
          `select pg_get_constraintdef(oid) as def from pg_constraint
           where conrelid='public.content_items'::regclass and contype='c' and pg_get_constraintdef(oid) like '%game_kind%'`,
        )
      ).rows[0]!.def
      expect(check).toMatch(/memory/)
      expect(check).toMatch(/sequence/)
      expect(check).toMatch(/counting/)
      const policy = (
        await db.query<{ qual: string; with_check: string }>(
          `select qual, with_check from pg_policies
           where schemaname='public' and tablename='content_items' and policyname='items staff update'`,
        )
      ).rows[0]!
      expect(policy.qual).toMatch(/is_staff/)
      expect(policy.with_check).toMatch(/is_staff/)
      // the privileges before the proposal are exactly the eight the record lists
      expect(await updatable('authenticated')).toEqual([
        'age_max',
        'age_min',
        'category_id',
        'country_code',
        'featured',
        'search_text',
        'status',
        'thumbnail_url',
      ])
      expect(await updatable('anon')).toEqual([])
      expect(
        (
          await db.query<{ ok: boolean }>(
            `select has_table_privilege('authenticated','public.content_items','UPDATE') as ok`,
          )
        ).rows[0]!.ok,
      ).toBe(false)
    })

    it('the grant adds game_kind and nothing else, and running it twice changes nothing', async () => {
      const before = await updatable('authenticated')
      expect(await set('memory')).toHaveProperty('error') // refused before the grant
      await db.exec(GRANT)
      const after = await updatable('authenticated')
      expect(after.filter((c) => !before.includes(c))).toEqual(['game_kind'])
      expect(before.filter((c) => !after.includes(c))).toEqual([])
      await db.exec(GRANT)
      expect(await updatable('authenticated')).toEqual(after)
      expect(await updatable('anon')).toEqual([])
      expect(
        (
          await db.query<{ ok: boolean }>(
            `select has_table_privilege('authenticated','public.content_items','UPDATE') as ok`,
          )
        ).rows[0]!.ok,
      ).toBe(false)
    })

    it('with the grant: RLS and the check still decide who and what', async () => {
      await db.exec(GRANT)
      expect(await set('memory')).toEqual({ rows: 1 })
      expect(await kind()).toBe('memory')
      expect(await set('chess')).toHaveProperty('error') // the existing CHECK
      expect(await set('counting', NOBODY)).toEqual({ rows: 0 }) // no role: no row matches
      expect(
        await attempt(
          'anon',
          null,
          `update public.content_items set game_kind='counting' where slug='g1'`,
        ),
      ).toHaveProperty('error')
      for (const sql of [
        `update public.content_items set slug='x' where slug='g1'`,
        `update public.content_items set content_type='story' where slug='g1'`,
        `update public.content_items set is_sample=true where slug='g1'`,
      ])
        expect(await attempt('authenticated', EDITOR, sql)).toHaveProperty(
          'error',
        )
      expect(await kind()).toBe('memory')
    })

    it('the rollback returns the privileges to what they were and keeps stored values', async () => {
      await db.exec(GRANT)
      await set('sequence')
      await db.exec(ROLLBACK)
      expect(await updatable('authenticated')).not.toContain('game_kind')
      expect(await updatable('authenticated')).toHaveLength(8)
      expect(await kind()).toBe('sequence')
      expect(await set('memory')).toHaveProperty('error')
    })
  },
)
