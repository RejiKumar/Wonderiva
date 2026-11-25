import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

const root = resolve(__dirname, '../../../..')

export async function createDb(opts: { seed?: boolean } = { seed: true }) {
  const db = new PGlite({ extensions: { pg_trgm } })
  await db.exec(
    readFileSync(resolve(root, 'supabase/tests/bootstrap.sql'), 'utf8'),
  )
  for (const f of readdirSync(resolve(root, 'supabase/migrations')).sort()) {
    await db.exec(readFileSync(resolve(root, 'supabase/migrations', f), 'utf8'))
  }
  if (opts.seed !== false)
    await db.exec(readFileSync(resolve(root, 'supabase/seed.sql'), 'utf8'))
  return db
}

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
