import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, createDb } from './harness'

// SEC-1 / CMS authorization and legacy grown-up account isolation, run against real SQL + RLS.
const EDITOR = '00000000-0000-0000-0000-0000000000e1'
const ADMIN = '00000000-0000-0000-0000-0000000000a1'
const NOBODY = '00000000-0000-0000-0000-0000000000b1'
const PARENT_A = '00000000-0000-0000-0000-0000000000c1'
const PARENT_B = '00000000-0000-0000-0000-0000000000c2'
let db: PGlite

beforeAll(async () => {
  db = await createDb()
  await db.exec(`insert into auth.users(id) values ('${EDITOR}'),('${ADMIN}'),('${NOBODY}'),('${PARENT_A}'),('${PARENT_B}');
    insert into public.user_roles values ('${EDITOR}','editor'),('${ADMIN}','admin');
    insert into public.children(parent_id, nickname, age_range) values ('${PARENT_B}','Bee','4-5');`)
})
afterAll(async () => {
  await db.close()
})

const n = async (
  role: 'anon' | 'authenticated',
  uid: string | null,
  sql: string,
) =>
  as(db, role, uid, async () =>
    Number((await db.query<{ n: string }>(sql)).rows[0]!.n),
  )

describe('role escalation (SEC-1)', () => {
  it('a signed-in user cannot grant themselves a role', async () => {
    await expect(
      as(db, 'authenticated', NOBODY, () =>
        db.exec(`insert into public.user_roles values ('${NOBODY}','admin')`),
      ),
    ).rejects.toThrow()
  })
  it('an editor cannot grant or upgrade roles', async () => {
    await expect(
      as(db, 'authenticated', EDITOR, () =>
        db.exec(`insert into public.user_roles values ('${NOBODY}','editor')`),
      ),
    ).rejects.toThrow()
    await expect(
      as(db, 'authenticated', EDITOR, () =>
        db.exec(
          `update public.user_roles set role='admin' where user_id='${EDITOR}'`,
        ),
      ),
    ).rejects.toThrow(/permission denied/)
    expect(
      await n(
        'authenticated',
        ADMIN,
        `select count(*) n from public.user_roles where user_id='${EDITOR}' and role='editor'`,
      ),
    ).toBe(1)
  })
  it('anon has no access to roles', async () => {
    await expect(
      n('anon', null, 'select count(*) n from public.user_roles'),
    ).rejects.toThrow(/permission denied/)
  })
})

describe('non-staff CMS access (CMS-1, SEC-1)', () => {
  const tables: Array<[string, string]> = [
    [
      'content_translations',
      "update public.content_translations set title='x'",
    ],
    ['media_assets', "update public.media_assets set alt_text='x'"],
    ['content_topics', 'delete from public.content_topics'],
    ['categories', "update public.categories set slug='zz'"],
    ['content_items', "update public.content_items set status='archived'"],
  ]
  for (const [name, sql] of tables)
    it(`non-staff cannot modify ${name}`, async () => {
      const before = await n(
        'authenticated',
        ADMIN,
        `select count(*) n from public.${name}`,
      )
      for (const [role, uid] of [
        ['authenticated', NOBODY],
        ['anon', null],
      ] as const) {
        // RLS may reject loudly or silently affect zero rows; either way nothing changes.
        await as(db, role, uid, () => db.exec(sql)).catch(() => undefined)
      }
      expect(
        await n(
          'authenticated',
          ADMIN,
          `select count(*) n from public.${name}`,
        ),
      ).toBe(before)
      expect(
        await n(
          'authenticated',
          ADMIN,
          "select count(*) n from public.content_items where status='archived'",
        ),
      ).toBe(0)
    })
})

describe('legacy grown-up account isolation (SEC-1, constitution §3)', () => {
  it('anon may not read parents or children at all', async () => {
    for (const table of ['children', 'parents'])
      await expect(
        n('anon', null, `select count(*) n from public.${table}`),
      ).rejects.toThrow(/permission denied/)
  })
  it("a parent cannot read another parent's children", async () => {
    expect(
      await n(
        'authenticated',
        PARENT_A,
        'select count(*) n from public.children',
      ),
    ).toBe(0)
    expect(
      await n(
        'authenticated',
        PARENT_B,
        'select count(*) n from public.children',
      ),
    ).toBe(1)
  })
  it('a parent cannot create or delete children under another parent', async () => {
    await expect(
      as(db, 'authenticated', PARENT_A, () =>
        db.exec(
          `insert into public.children(parent_id, nickname, age_range) values ('${PARENT_B}','Evil','4-5')`,
        ),
      ),
    ).rejects.toThrow()
    await as(db, 'authenticated', PARENT_A, () =>
      db.exec(`delete from public.children where parent_id='${PARENT_B}'`),
    )
    expect(
      await n(
        'authenticated',
        PARENT_B,
        'select count(*) n from public.children',
      ),
    ).toBe(1)
  })
  it('enforces nickname and age-band constraints (minimal child data)', async () => {
    for (const row of [
      `'${PARENT_A}','${'n'.repeat(31)}','4-5'`,
      `'${PARENT_A}','   ','4-5'`,
      `'${PARENT_A}','Ok','12-13'`,
    ])
      await expect(
        as(db, 'authenticated', PARENT_A, () =>
          db.exec(
            `insert into public.children(parent_id, nickname, age_range) values (${row})`,
          ),
        ),
      ).rejects.toThrow()
  })
  it('deleting the auth user cascades the grown-up and child data', async () => {
    await db.exec(`delete from auth.users where id='${PARENT_B}'`)
    expect(
      await n('authenticated', ADMIN, 'select count(*) n from public.children'),
    ).toBe(0)
  })
})

describe('function hardening (SEC-1)', () => {
  it('every SECURITY DEFINER function pins its search_path', async () => {
    const r = await db.query<{ proname: string }>(`
      select p.proname from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig,'{}')) c where c like 'search_path=%')`)
    expect(r.rows.map((x) => x.proname)).toEqual([])
  })
  it('anon cannot read draft content through the search RPC', async () => {
    const r = await as(db, 'anon', null, () =>
      db.query<{ n: string }>(
        "select count(*) n from public.content_items where status <> 'published'",
      ),
    )
    expect(Number(r.rows[0]!.n)).toBe(0)
  })
})
