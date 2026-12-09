#!/usr/bin/env node
/**
 * Preflight before applying migrations to the Supabase STAGING project.
 * It NEVER pushes. It checks the target, lists migration history and runs `db push --dry-run`.
 * It applies nothing, but it does connect to the hosted database. It requires SUPABASE_DB_PASSWORD: without
 * one the CLI creates a temporary database login role with owner rights, which is a change to the project
 * (docs/supabase-login-role-report.md).
 *
 * Set STAGING_PROJECT_REF=<ref> and SUPABASE_DB_PASSWORD, then: node scripts/staging-preflight.mjs
 * (both shells: docs/release-runbook.md step 2)
 *
 * Prerequisites (done by the owner, secrets stay on the owner's machine):
 *   npx supabase login
 *   npx supabase link --project-ref <ref>
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ref = process.env.STAGING_PROJECT_REF?.trim()
const fail = (msg) => {
  console.error(`STOP: ${msg}`)
  process.exit(2)
}

if (!ref || !/^[a-z]{20}$/.test(ref))
  fail('set STAGING_PROJECT_REF to the 20-letter staging project ref.')
if (!process.env.SUPABASE_DB_PASSWORD)
  fail(
    'set SUPABASE_DB_PASSWORD first. Without it the Supabase CLI creates a temporary database login role.',
  )

// Guard: never target the legacy project whose URL sits in apps/web/.env.local.
const envLocal = join(root, 'apps/web/.env.local')
if (existsSync(envLocal)) {
  const m = /VITE_SUPABASE_URL=https:\/\/([a-z]+)\./.exec(
    readFileSync(envLocal, 'utf8'),
  )
  if (m && m[1] === ref)
    fail(
      'STAGING_PROJECT_REF equals the project in apps/web/.env.local (legacy project). Refusing.',
    )
}

const linkedFile = join(root, 'supabase/.temp/project-ref')
const linked = existsSync(linkedFile)
  ? readFileSync(linkedFile, 'utf8').trim()
  : null
if (linked !== ref)
  fail(
    `linked project is ${linked ?? 'NONE'}, expected ${ref}. Run: npx supabase link --project-ref ${ref}`,
  )

const run = (args) => {
  console.log(`\n$ npx supabase ${args.join(' ')}`)
  const r = spawnSync('npx', ['supabase', ...args], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  })
  if (r.status !== 0) fail(`command failed (exit ${r.status}).`)
}

console.log(`Target project ref: ${ref}  (matches linked project)`)
run(['--version'])
run(['migration', 'list', '--linked']) // reads local vs remote history
run(['db', 'push', '--linked', '--dry-run']) // preview only
console.log(
  '\nPreflight complete. Nothing was applied. Review the dry-run list above; apply only after the owner approves.',
)
