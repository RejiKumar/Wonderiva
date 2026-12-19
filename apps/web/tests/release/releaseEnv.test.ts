import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { decideCommit } from '../../scripts/build-info.mjs'
import { planBuild, validateReleaseEnv } from '../../scripts/release-env.mjs'
import { verifyBundle } from '../../scripts/verify-bundle.mjs'
import {
  fixture,
  jwt,
  KEY,
  OTHER_REF,
  REF,
  releaseEnv,
  removeFixtures,
  URL,
} from './harness'

// OPS-3: the rules themselves. Every value here is invented.
afterAll(removeFixtures)

const SECRET = 'sb_secret_InventedForTests0000_abcd1234'
const SERVICE = jwt({ role: 'service_role', ref: REF })
const ANON = jwt({ role: 'anon', ref: REF })

type Change = Record<string, string | undefined>
const check = (change: Change) =>
  validateReleaseEnv({ ...releaseEnv, ...change })

describe('release variables', () => {
  it('accepts a publishable key and a project-bound anon key', () => {
    for (const key of [KEY, ANON])
      expect(check({ VITE_SUPABASE_ANON_KEY: key })).toEqual({
        errors: [],
        release: {
          target: 'staging',
          projectRef: REF,
          url: URL,
          anonKey: key,
        },
      })
    expect(check({ VITE_SUPABASE_URL: `${URL}/` }).release?.url).toBe(URL)
    expect(check({ RELEASE_TARGET: 'production' }).errors).toEqual([])
  })

  // RELEASE_MIGRATIONS_VERIFIED is an attestation checked by migrationProblem in the release command, not by
  // validateReleaseEnv; tests/release/migrationGate.test.ts proves it is required (missing, empty, older, malformed).
  it.each(
    Object.keys(releaseEnv).filter(
      (name) => name !== 'RELEASE_MIGRATIONS_VERIFIED',
    ),
  )('requires %s', (name) => {
    for (const value of [undefined, '']) {
      const r = check({ [name]: value })
      expect(r.release).toBeNull()
      expect(r.errors.join('\n')).toContain(`${name} is missing`)
    }
  })

  it.each<[string, Change, RegExp]>([
    ['an unknown target', { RELEASE_TARGET: 'prod' }, /RELEASE_TARGET must/],
    ['a malformed ref', { RELEASE_PROJECT_REF: 'ABC' }, /20 lower-case/],
    [
      'another project than expected',
      { VITE_SUPABASE_URL: `https://${OTHER_REF}.supabase.co` },
      /different project/,
    ],
    [
      'plain http',
      { VITE_SUPABASE_URL: `http://${REF}.supabase.co` },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'a local address',
      { VITE_SUPABASE_URL: 'http://127.0.0.1:54321' },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'the template address',
      { VITE_SUPABASE_URL: 'https://YOUR-PROJECT-REF.supabase.co' },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'a path',
      { VITE_SUPABASE_URL: `${URL}/rest/v1` },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'credentials in the address',
      { VITE_SUPABASE_URL: `https://u:p@${REF}.supabase.co` },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'a look-alike host',
      { VITE_SUPABASE_URL: `${URL}.attacker.example` },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'a secret key',
      { VITE_SUPABASE_ANON_KEY: SECRET },
      /secret key \(sb_secret_\)/,
    ],
    [
      'a service_role token',
      { VITE_SUPABASE_ANON_KEY: SERVICE },
      /role is not "anon"/,
    ],
    [
      'a signed-in user token',
      { VITE_SUPABASE_ANON_KEY: jwt({ role: 'authenticated', ref: REF }) },
      /role is not "anon"/,
    ],
    [
      'an anon key of another project',
      { VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon', ref: OTHER_REF }) },
      /does not name the project/,
    ],
    [
      'the e2e dummy key',
      { VITE_SUPABASE_ANON_KEY: 'fake-anon-key-for-e2e' },
      /neither a publishable key/,
    ],
    [
      'the template key',
      { VITE_SUPABASE_ANON_KEY: 'YOUR-SUPABASE-ANON-OR-PUBLISHABLE-KEY' },
      /neither a publishable key/,
    ],
    [
      'quotes around the key',
      { VITE_SUPABASE_ANON_KEY: `"${KEY}"` },
      /neither a publishable key/,
    ],
    [
      'a secret in the address variable',
      { VITE_SUPABASE_URL: SECRET },
      /VITE_SUPABASE_URL must be/,
    ],
    [
      'the local data source',
      { VITE_DATA_SOURCE: 'local' },
      /VITE_DATA_SOURCE must not be set/,
    ],
    [
      'test billing (a release never has a paywall, D-081)',
      { VITE_BILLING: 'test' },
      /Unexpected variable VITE_BILLING/,
    ],
    [
      'an unexpected VITE_ variable',
      { VITE_SERVICE_KEY: SECRET },
      /Unexpected variable VITE_SERVICE_KEY/,
    ],
    [
      'a differently cased name',
      { vite_supabase_extra: 'x-invented' },
      /Unexpected variable vite_supabase_extra/,
    ],
    ['a development NODE_ENV', { NODE_ENV: 'development' }, /NODE_ENV/],
  ])('refuses %s, without printing any value', (_, change, message) => {
    const r = check(change)
    expect(r.release).toBeNull()
    const text = r.errors.join('\n')
    expect(text).toMatch(message)
    for (const value of [...Object.values(change), KEY, SECRET, SERVICE])
      if (value && value.length > 8 && value !== 'development')
        expect(text.includes(value), 'a value is printed').toBe(false)
  })
})

describe('which builds are allowed', () => {
  const build = (mode: string, env: Change) => () =>
    planBuild({ command: 'build', mode, env })
  it('a plain build with no variables is unconfigured and reads no file', () => {
    expect(build('production', {})()).toEqual({
      readEnvFiles: false,
      e2e: false,
      release: null,
    })
  })
  it('a release must be a production-mode build', () => {
    expect(build('development', releaseEnv)).toThrow(/mode "production"/)
  })
  it('the dev server and tests are unchanged', () => {
    expect(
      planBuild({
        command: 'serve',
        mode: 'development',
        env: { VITE_X: '1' },
      }),
    ).toMatchObject({ readEnvFiles: true, release: null })
  })
})

describe('commit stamp', () => {
  const head = '0123456789abcdef0123456789abcdef01234567'
  const base = { declared: null, head, dirty: false, target: null }
  it('records the checked-out commit, or says it is unknown', () => {
    expect(decideCommit(base).commit).toBe(head)
    expect(decideCommit({ ...base, head: null, dirty: null }).commit).toBe(
      'unknown',
    )
  })
  it('a release needs a commit that agrees with the checkout', () => {
    const release = { ...base, target: 'staging' as const }
    expect(() => decideCommit({ ...release, head: null })).toThrow(
      /needs a commit/,
    )
    expect(
      decideCommit({ ...release, head: null, declared: 'abc1234' }).commit,
    ).toBe('abc1234')
    expect(() => decideCommit({ ...release, declared: 'abc1234' })).toThrow(
      /not the commit/,
    )
    expect(() => decideCommit({ ...release, declared: 'v1.0' })).toThrow(
      /commit id/,
    )
    expect(
      decideCommit({ ...release, declared: head.slice(0, 7) }).commit,
    ).toBe(head)
  })
  it('production refuses uncommitted changes; staging records them', () => {
    expect(() =>
      decideCommit({ ...base, dirty: true, target: 'production' }),
    ).toThrow(/uncommitted changes/)
    expect(
      decideCommit({ ...base, dirty: true, target: 'staging' })
        .uncommittedChanges,
    ).toBe(true)
  })
})

describe('bundle verification', () => {
  const release = validateReleaseEnv(releaseEnv).release!
  const good: Record<string, string> = {
    'index.html': '<!doctype html>',
    'sw.js': '',
    'version.json': JSON.stringify({
      release: 'staging',
      supabaseProjectRef: REF,
    }),
    'assets/app.js': `const u="${URL}",k="${KEY}"`,
  }
  const verify = (
    changes: Record<string, string | null> = {},
    env: Record<string, string> = {},
  ) => {
    const root = fixture({})
    const distDir = join(root, 'out')
    mkdirSync(join(distDir, 'assets'), { recursive: true })
    for (const [name, text] of Object.entries({ ...good, ...changes }))
      if (text !== null) writeFileSync(join(distDir, name), text)
    return verifyBundle({ distDir, release, env })
  }

  it('accepts a bundle for the target', () => {
    expect(verify()).toEqual([])
  })

  it.each<[string, Record<string, string | null>, RegExp]>([
    ['no build', { 'index.html': null }, /no built app/],
    ['no service worker', { 'sw.js': null }, /sw\.js is missing/],
    ['no version file', { 'version.json': null }, /version\.json is missing/],
    [
      'another target',
      {
        'version.json': JSON.stringify({
          release: 'production',
          supabaseProjectRef: REF,
        }),
      },
      /not built for RELEASE_TARGET/,
    ],
    [
      'no project address',
      { 'assets/app.js': `const k="${KEY}"` },
      /project URL/,
    ],
    ['no key', { 'assets/app.js': `const u="${URL}"` }, /public key/],
    [
      'a second project',
      { 'assets/b.js': `"https://${OTHER_REF}.supabase.co"` },
      /other than RELEASE_PROJECT_REF/,
    ],
    ['a secret key', { 'assets/b.js': `"${SECRET}"` }, /secret key/],
    ['a secret in a file of any type', { 'notes.md': SECRET }, /secret key/],
    [
      'a service_role token',
      { 'assets/b.js': `"${SERVICE}"` },
      /service_role token/,
    ],
    [
      'another token',
      { 'assets/b.js': `"${ANON}"` },
      /token other than the configured/,
    ],
    [
      'another publishable key',
      { 'assets/b.js': '"sb_publishable_SomeOtherInventedKey_000000"' },
      /publishable key other/,
    ],
    [
      'a database password',
      {
        'assets/b.js':
          '"postgresql://postgres:invented@db.example:5432/postgres"',
      },
      /connection string/,
    ],
    [
      'a local address',
      { 'assets/b.js': '"http://127.0.0.1:54321"' },
      /local Supabase address/,
    ],
    ['the test key', { 'assets/b.js': '"fake-anon-key-for-e2e"' }, /test key/],
    [
      'a template value',
      { 'assets/b.js': '"https://YOUR-PROJECT-REF.supabase.co"' },
      /placeholder/,
    ],
    [
      'the local database',
      { 'assets/b.js': '"local-staff@example.invalid"' },
      /in-browser test database/,
    ],
    ['its binary', { 'assets/pglite.wasm': '' }, /in-browser test database/],
    ['an env file', { '.env.production': 'A=1' }, /environment file/],
  ])('rejects %s', (_, changes, message) => {
    const text = verify(changes).join('\n')
    expect(text).toMatch(message)
    for (const value of [SECRET, SERVICE, ANON])
      expect(text.includes(value), 'a value is printed').toBe(false)
  })

  it('rejects the value of a sensitive process variable, naming only the variable', () => {
    const value = 'invented-database-password-0000'
    const text = verify(
      { 'assets/b.js': `"${value}"` },
      { SUPABASE_DB_PASSWORD: value },
    ).join('\n')
    expect(text).toContain('SUPABASE_DB_PASSWORD')
    expect(text.includes(value)).toBe(false)
  })
})
