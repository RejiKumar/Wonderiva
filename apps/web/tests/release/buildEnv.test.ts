import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { resolveConfig } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  configFile,
  fixture,
  found,
  releaseEnv,
  removeFixtures,
  URL,
  vite,
} from './harness'

// OPS-3: what can reach the client bundle, checked with the real vite.config.ts and the real Vite command on
// a throwaway app that has a dummy file for every .env name Vite knows.
const NAMES = [
  '.env',
  '.env.local',
  '.env.production',
  '.env.production.local',
  '.env.staging',
  '.env.staging.local',
  '.env.development',
  '.env.development.local',
  '.env.e2e',
  '.env.e2e.local',
]
const marker = (file: string) => `leaked-from${file.replaceAll('.', '-')}-end`
const MARKERS = NAMES.map(marker)
const dummyFiles = Object.fromEntries(
  NAMES.map((file) => [
    file,
    // Different names per variable, so that several files can leak at once.
    `VITE_SUPABASE_URL=${marker(file)}\nVITE_SUPABASE_ANON_KEY=${marker(file)}\nVITE_FIXTURE_EXTRA=${marker(file)}\n`,
  ]),
)

let root: string
beforeAll(() => {
  root = fixture(dummyFiles)
})
afterAll(removeFixtures)

describe('a build never reads a .env file', () => {
  it.each(['production', 'staging', 'development'])(
    'plain build, mode %s',
    (mode) => {
      const out = join(root, `out-${mode}`)
      const r = vite(root, ['--mode', mode, '--outDir', out])
      expect(r.status, r.output).toBe(0)
      expect(found(out, MARKERS)).toEqual([])
    },
  )

  it('e2e build: takes the given process values and the committed data source only', () => {
    const out = join(root, 'out-e2e')
    const r = vite(root, ['--mode', 'e2e', '--outDir', out], {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_ANON_KEY: 'fake-anon-key-for-e2e',
    })
    expect(r.status, r.output).toBe(0)
    expect(found(out, MARKERS)).toEqual([])
    expect(
      found(out, [
        'http://127.0.0.1:54321',
        'fake-anon-key-for-e2e',
        '`local`',
        '"local"',
      ]).length,
    ).toBeGreaterThanOrEqual(3)
  })

  it('release variables: the bundle holds them and nothing from a file', () => {
    const out = join(root, 'out-release')
    // as the release command runs it: into the folder it names
    const r = vite(root, ['--outDir', out], {
      ...releaseEnv,
      WONDER_RELEASE_OUTDIR: out,
    })
    expect(r.status, r.output).toBe(0)
    expect(found(out, MARKERS)).toEqual([])
    expect(found(out, [URL])).toEqual([URL])
  })

  it('the development server still reads the developer files', async () => {
    const config = await resolveConfig(
      { configFile, root, mode: 'development', logLevel: 'silent' },
      'serve',
      'development',
    )
    expect(config.env.VITE_FIXTURE_EXTRA).toBe(marker('.env.development.local'))
  })
})

describe('a build refuses what it must not ship', () => {
  it.each([
    ['VITE_SUPABASE_ANON_KEY', 'value-that-must-not-be-printed'],
    ['VITE_DATA_SOURCE', 'local'],
    ['VITE_ANYTHING_ELSE', 'value-that-must-not-be-printed'],
  ])('plain build with %s in the process', (name, value) => {
    const out = join(root, `out-refused-${name}`)
    const r = vite(root, ['--outDir', out], { [name]: value })
    expect(r.status).not.toBe(0)
    expect(r.output).toContain(name)
    expect(r.output).not.toContain('value-that-must-not-be-printed')
    expect(existsSync(join(out, 'index.html'))).toBe(false)
  })

  it('a release target without its variables', () => {
    const out = join(root, 'out-missing')
    const r = vite(root, ['--outDir', out], { RELEASE_TARGET: 'production' })
    expect(r.status).not.toBe(0)
    for (const name of [
      'RELEASE_PROJECT_REF',
      'VITE_SUPABASE_URL',
      'VITE_SUPABASE_ANON_KEY',
    ])
      expect(r.output).toContain(name)
    expect(existsSync(join(out, 'index.html'))).toBe(false)
  })

  it('a test build written to the release directory "dist"', () => {
    const r = vite(root, ['--mode', 'e2e'])
    expect(r.status).not.toBe(0)
    expect(r.output).toContain('dist-e2e')
    expect(existsSync(join(root, 'dist', 'index.html'))).toBe(false)
  })
})
