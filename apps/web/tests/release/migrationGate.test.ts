import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  MIGRATION_VARIABLE,
  migrationProblem,
  newestMigration,
} from '../../scripts/release-env.mjs'
import {
  appDir,
  fixture,
  NEWEST_MIGRATION,
  node,
  releaseEnv,
  removeFixtures,
} from './harness'

// OPS-9, PD-4: the application that reads `parents.language_selected_at` (migration 9) is not built for a
// project whose migrations the operator has not stated as verified.
afterAll(removeFixtures)

const MIGRATION_9 = '20261127130000'
const releaseScript = join(appDir, 'scripts/release-build.mjs')
const { RELEASE_MIGRATIONS_VERIFIED: _stated, ...withoutStatement } = releaseEnv
void _stated
const release = (root: string, env: Record<string, string>) =>
  node([releaseScript, `--root=${root}`], env)

describe('the newest migration of a commit', () => {
  it('this commit contains migration 9 or a later one', () => {
    expect(NEWEST_MIGRATION >= MIGRATION_9).toBe(true)
  })
  it('is read from the file names, ignoring anything that is not a migration', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wonder-migrations-'))
    try {
      for (const name of [
        '20261007120000_a.sql',
        '20261127130000_language_choice.sql',
        '20261125100000_b.sql',
        'notes.md',
        '99999999999999.sql',
        '2026_bad_name.sql',
      ])
        writeFileSync(join(dir, name), '')
      expect(newestMigration(dir)).toBe('20261127130000')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  it('is null for a folder with no migration', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wonder-migrations-'))
    try {
      expect(newestMigration(dir)).toBeNull()
      expect(migrationProblem({}, null)).toMatch(/No migration file/)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('what the operator must state', () => {
  const newest = MIGRATION_9
  const problem = (value?: string) =>
    migrationProblem(
      value === undefined ? {} : { [MIGRATION_VARIABLE]: value },
      newest,
    )
  it('accepts the newest migration, and a newer project (an older build for a rollback)', () => {
    expect(problem(newest)).toBeNull()
    expect(problem('20270101000000')).toBeNull()
  })
  it.each([
    ['nothing', undefined, /is missing/],
    ['an empty value', '', /is missing/],
    ['an older migration (migration 8)', '20261127120000', /older migration/],
    ['a much older one', '20200101000000', /older migration/],
    ['text', 'migration-9', /14-digit/],
    ['too few digits', '2026112713', /14-digit/],
    ['too many digits', '202611271300000', /14-digit/],
    ['a version with spaces', ' 20261127130000', /14-digit/],
  ])('refuses %s', (_, value, expected) => {
    const text = problem(value)
    expect(text).toMatch(expected)
    // says what to do, and names the version this commit needs
    expect(text).toContain(newest)
    expect(text).toContain('docs/deployment.md')
    // never repeats what it was given (unless it is part of the version the message must name anyway)
    if (value && value.trim() && !newest.includes(value.trim()))
      expect(text).not.toContain(value)
  })
})

describe('the release command refuses without the statement', () => {
  const out = (root: string) => existsSync(join(root, 'dist/index.html'))
  // A refusal comes before any build, so these are quick.
  it.each([
    ['missing', withoutStatement],
    [
      'older than this commit',
      { ...withoutStatement, [MIGRATION_VARIABLE]: '20261127120000' },
    ],
    ['not a version', { ...withoutStatement, [MIGRATION_VARIABLE]: 'yes' }],
  ])(
    'stops, builds nothing and leaves nothing to deploy when it is %s',
    (_, env) => {
      const root = fixture()
      mkdirSync(join(root, 'dist'), { recursive: true })
      writeFileSync(join(root, 'dist/index.html'), 'earlier build')
      const r = release(root, env as Record<string, string>)
      expect(r.status).toBe(2)
      expect(r.output).toContain(MIGRATION_VARIABLE)
      expect(r.output).toContain(NEWEST_MIGRATION)
      expect(r.output).not.toContain('== build')
      expect(out(root)).toBe(false)
      // no key or address is ever printed
      expect(r.output).not.toContain(releaseEnv.VITE_SUPABASE_ANON_KEY)
    },
  )

  it('goes on to build, and says what was stated, when the project is at least as new as the commit', () => {
    const root = fixture()
    const r = release(root, {
      ...releaseEnv,
      [MIGRATION_VARIABLE]: '99991231235959',
    })
    expect(r.status).toBe(0)
    expect(r.output).toContain('stated as verified on the project')
    expect(out(root)).toBe(true)
  })
})
