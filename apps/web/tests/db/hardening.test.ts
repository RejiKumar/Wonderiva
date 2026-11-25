import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { applyMigration, as, createDb } from './harness'

// Migration 20261125120000_hardening.sql: SVG ban in the public bucket, role cascade, parent language.
const HARDENING = '20261125120000_hardening.sql'
const U1 = '00000000-0000-0000-0000-0000000000d1'
const U2 = '00000000-0000-0000-0000-0000000000d2'
const GHOST = '00000000-0000-0000-0000-0000000000dd'

describe('media bucket (gap 1)', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false, storage: true })
  })
  afterAll(async () => {
    await db.close()
  })

  it('no longer accepts SVG but keeps the other media types', async () => {
    const r = await db.query<{ t: string[] }>(
      "select allowed_mime_types t from storage.buckets where id = 'media'",
    )
    const types = r.rows[0]!.t
    expect(types).not.toContain('image/svg+xml')
    for (const ok of [
      'image/png',
      'image/jpeg',
      'image/webp',
      'audio/mpeg',
      'video/mp4',
      'text/vtt',
    ])
      expect(types).toContain(ok)
  })
  it('is public-read and keeps the size limit', async () => {
    const r = await db.query<{ public: boolean; file_size_limit: string }>(
      "select public, file_size_limit from storage.buckets where id = 'media'",
    )
    expect(r.rows[0]!.public).toBe(true)
    expect(Number(r.rows[0]!.file_size_limit)).toBe(52428800)
  })
  it('is a no-op on plain Postgres without the storage schema', async () => {
    const plain = await createDb({ seed: false })
    await plain.close()
  })
})

describe('staff roles follow their auth user (gap 2)', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false })
    await db.exec(`insert into auth.users(id) values ('${U1}'),('${U2}');
      insert into public.user_roles values ('${U1}','editor'),('${U1}','admin'),('${U2}','editor');`)
  })
  afterAll(async () => {
    await db.close()
  })

  it('rejects a role for a user that does not exist', async () => {
    await expect(
      db.exec(`insert into public.user_roles values ('${GHOST}','editor')`),
    ).rejects.toThrow()
  })
  it('deleting the auth user removes all of their roles, and only theirs', async () => {
    await db.exec(`delete from auth.users where id = '${U1}'`)
    const r = await db.query<{ user_id: string }>(
      'select user_id from public.user_roles',
    )
    expect(r.rows.map((x) => x.user_id)).toEqual([U2])
  })
  it('removes already-orphaned roles when upgrading an existing database', async () => {
    const old = await createDb({ seed: false, stopBefore: HARDENING })
    await old.exec(`insert into auth.users(id) values ('${U1}');
      insert into public.user_roles values ('${U1}','editor'),('${GHOST}','admin');`)
    await applyMigration(old, HARDENING)
    const r = await old.query<{ user_id: string }>(
      'select user_id from public.user_roles',
    )
    expect(r.rows.map((x) => x.user_id)).toEqual([U1])
    await old.close()
  })
  it('a former staff member loses access once their account is deleted', async () => {
    await db.exec(`insert into auth.users(id) values ('${U1}');
      insert into public.user_roles values ('${U1}','admin');`)
    const staff = async () =>
      as(db, 'authenticated', U1, async () =>
        Boolean(
          (await db.query<{ s: boolean }>('select public.is_staff() s'))
            .rows[0]!.s,
        ),
      )
    expect(await staff()).toBe(true)
    await db.exec(`delete from auth.users where id = '${U1}'`)
    expect(await staff()).toBe(false)
  })
})

describe('parents.language accepts any supported language (gap 4)', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false })
    await db.exec(`insert into auth.users(id) values ('${U1}')`)
  })
  afterAll(async () => {
    await db.close()
  })
  const setLang = (v: string) =>
    as(db, 'authenticated', U1, () =>
      db.query('update public.parents set language = $1 where id = $2', [
        v,
        U1,
      ]),
    )
  const lang = async () =>
    (
      await db.query<{ language: string }>(
        `select language from public.parents where id = '${U1}'`,
      )
    ).rows[0]!.language

  it('new accounts still default to English, even with no languages seeded', async () => {
    expect(await lang()).toBe('en')
  })
  it('accepts all nine product languages', async () => {
    for (const code of ['en', 'ta', 'ml', 'hi', 'ar', 'es', 'fr', 'ja', 'zh']) {
      await setLang(code)
      expect(await lang()).toBe(code)
    }
  })
  it('rejects malformed codes', async () => {
    await setLang('ta')
    for (const bad of ['', 'english', 'EN', 'e', "en'; drop table x;--", 'a1'])
      await expect(setLang(bad)).rejects.toThrow()
    expect(await lang()).toBe('ta')
  })
  it('does not let one parent change another parent’s language', async () => {
    await db.exec(`insert into auth.users(id) values ('${U2}')`)
    await as(db, 'authenticated', U2, () =>
      db.query('update public.parents set language = $1 where id = $2', [
        'fr',
        U1,
      ]),
    )
    expect(await lang()).toBe('ta')
  })
})
