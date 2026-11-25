import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

const root = resolve(__dirname, '../../../..')

/** Minimal stand-in for Supabase Storage so storage migrations can be exercised (ADR-003). */
const STORAGE_STUB = `
create schema if not exists storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;`

export async function createDb(
  opts: { seed?: boolean; storage?: boolean; stopBefore?: string } = {
    seed: true,
  },
) {
  const db = new PGlite({ extensions: { pg_trgm } })
  await db.exec(
    readFileSync(resolve(root, 'supabase/tests/bootstrap.sql'), 'utf8'),
  )
  if (opts.storage) await db.exec(STORAGE_STUB)
  for (const f of migrationFiles()) {
    if (opts.stopBefore && f >= opts.stopBefore) break
    await applyMigration(db, f)
  }
  if (opts.seed !== false)
    await db.exec(readFileSync(resolve(root, 'supabase/seed.sql'), 'utf8'))
  return db
}

export const migrationFiles = () =>
  readdirSync(resolve(root, 'supabase/migrations')).sort()

export const applyMigration = (db: PGlite, file: string) =>
  db.exec(readFileSync(resolve(root, 'supabase/migrations', file), 'utf8'))

/** Run `fn` as a Supabase-like role. userId sets auth.uid(). */
export async function as<T>(
  db: PGlite,
  role: 'anon' | 'authenticated',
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
