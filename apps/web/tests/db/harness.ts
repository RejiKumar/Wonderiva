import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

const root = resolve(__dirname, '../../../..')

/**
 * Minimal stand-in for Supabase Storage so storage migrations can be exercised (ADR-003).
 * Hosted Storage grants the API roles access to its objects table and relies on RLS.
 */
const STORAGE_STUB = `
create schema if not exists storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;`

/** `open`: older projects (API roles get everything on new objects). `revoked`: the staging project. */
export type DefaultPrivileges = 'open' | 'revoked'

export async function createDb(
  opts: {
    seed?: boolean
    storage?: boolean
    stopBefore?: string
    defaultPrivileges?: DefaultPrivileges
  } = {
    seed: true,
  },
) {
  const db = new PGlite({ extensions: { pg_trgm } })
  await db.exec(
    readFileSync(resolve(root, 'supabase/tests/bootstrap.sql'), 'utf8'),
  )
  if (opts.defaultPrivileges === 'revoked')
    await db.exec(
      readFileSync(
        resolve(root, 'supabase/tests/staging-default-privileges.sql'),
        'utf8',
      ),
    )
  if (opts.storage) await db.exec(STORAGE_STUB)
  for (const f of migrationFiles()) {
    if (opts.stopBefore && f >= opts.stopBefore) break
    await applyMigration(db, f)
  }
  if (opts.seed !== false) {
    // The seed is generated for the newest schema. A database stopped before the subscriptions migration gets its one
    // column first, so the seed can be loaded; that migration (`add column if not exists`) is unchanged by it.
    if (opts.stopBefore && opts.stopBefore <= '20261219100000')
      await db.exec(
        "alter table public.content_items add column if not exists access text not null default 'free'",
      )
    await db.exec(readFileSync(resolve(root, 'supabase/seed.sql'), 'utf8'))
  }
  return db
}

export const migrationFiles = () =>
  readdirSync(resolve(root, 'supabase/migrations')).sort()

export const applyMigration = (db: PGlite, file: string) =>
  db.exec(readFileSync(resolve(root, 'supabase/migrations', file), 'utf8'))

export type Role =
  'anon' | 'authenticated' | 'service_role' | 'supabase_auth_admin'

/** Run `fn` as a Supabase-like role. userId sets auth.uid(). */
export async function as<T>(
  db: PGlite,
  role: Role,
  userId: string | null,
  fn: () => Promise<T>,
): Promise<T> {
  await db.exec(
    `set role ${role}; select set_config('request.jwt.claim.sub', '${userId ?? ''}', false);`,
  )
  try {
    return await fn()
  } finally {
    await db.exec(
      `reset role; select set_config('request.jwt.claim.sub', '', false);`,
    )
  }
}
