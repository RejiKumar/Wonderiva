import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import {
  appDir,
  fixture,
  found,
  jwt,
  KEY,
  node,
  OTHER_REF,
  REF,
  releaseEnv,
  removeFixtures,
  URL,
} from './harness'

// OPS-3 / OPS-8: the release command (build, verify, weight) and the weight gate on their own.
afterAll(removeFixtures)

const release = (
  root: string,
  extra: Record<string, string> = releaseEnv,
  out = join(root, 'dist'),
) =>
  node(
    [
      join(appDir, 'scripts/release-build.mjs'),
      `--root=${root}`,
      `--out=${out}`,
    ],
    extra,
  )

const weigh = (dist: string) =>
  node([join(appDir, 'scripts/measure-weight.mjs'), `--dist=${dist}`])

/** A directory that looks like the output of an earlier build. */
function stale(root: string) {
  mkdirSync(join(root, 'dist'))
  writeFileSync(join(root, 'dist/index.html'), 'earlier build')
  return join(root, 'dist')
}

describe('release build', () => {
  it('builds, verifies and weighs an app with only the supplied values', () => {
    const root = fixture({
      '.env.local': 'VITE_FIXTURE_EXTRA=leaked-from-env-local\n',
      '.env.production': 'VITE_DATA_SOURCE=leaked-data-source\n',
    })
    const r = release(root)
    expect(r.status, r.output).toBe(0)
    const dist = join(root, 'dist')
    expect(found(dist, [URL, KEY, 'leaked-'])).toEqual([URL, KEY])
    const order = [
      '== build',
      '== verify bundle',
      '== weight budget',
      'ready',
    ].map((s) => r.output.indexOf(s))
    expect(order.every((at, i) => at > (order[i - 1] ?? -1))).toBe(true)
    const version = JSON.parse(
      readFileSync(join(dist, 'version.json'), 'utf8'),
    ) as Record<string, unknown>
    expect(version).toMatchObject({
      service: 'wonder-web',
      release: 'staging',
      supabaseProjectRef: REF,
    })
    expect(version.commit).toMatch(/^[0-9a-f]{40}$/)
    expect(readFileSync(join(dist, 'index.html'), 'utf8')).toContain(
      `<meta name="wonder-version" content="${String(version.commit).slice(0, 12)}">`,
    )
    // Neither file is precached, and the cached app shell must not answer for them.
    const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
    expect(sw).not.toMatch(/url:"(?:version|health)\.json"/)
    expect(sw).toContain('version\\.json')
  })

  it.each<[string, Record<string, string>, string]>([
    ['no variables', {}, 'VITE_SUPABASE_URL is missing'],
    [
      'another project',
      { ...releaseEnv, VITE_SUPABASE_URL: `https://${OTHER_REF}.supabase.co` },
      'different project',
    ],
    [
      'a secret key',
      {
        ...releaseEnv,
        VITE_SUPABASE_ANON_KEY: 'sb_secret_InventedForTests0000_abcd1234',
      },
      'sb_secret_',
    ],
    [
      'a service_role key',
      {
        ...releaseEnv,
        VITE_SUPABASE_ANON_KEY: jwt({ role: 'service_role', ref: REF }),
      },
      'service_role',
    ],
    [
      'an unexpected VITE_ variable',
      { ...releaseEnv, VITE_EXTRA: 'invented-extra-value' },
      'VITE_EXTRA',
    ],
  ])('stops on %s and leaves nothing to deploy', (_, env, message) => {
    const root = fixture()
    const dist = stale(root)
    const r = release(root, env)
    expect(r.status).toBe(2)
    expect(r.output).toContain(message)
    for (const value of [env.VITE_SUPABASE_ANON_KEY, env.VITE_EXTRA])
      if (value)
        expect(r.output.includes(value), 'a value is printed').toBe(false)
    expect(existsSync(dist)).toBe(false)
  })

  it('removes a build that fails verification, before weighing it', () => {
    const root = fixture({
      'public/config.json': '{"api":"http://127.0.0.1:54321"}',
    })
    const r = release(root)
    expect(r.status).toBe(1)
    expect(r.output).toContain('config.json: contains a local Supabase address')
    expect(r.output).not.toContain('== weight budget')
    expect(existsSync(join(root, 'dist'))).toBe(false)
  })

  it('removes a build that is over the weight budget', () => {
    const root = fixture({
      'main.js': `globalThis.fixture = [import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, "${randomBytes(300_000).toString('base64')}"]\n`,
    })
    const r = release(root)
    expect(r.status).toBe(1)
    expect(r.output).toContain('Weight budget exceeded')
    expect(existsSync(join(root, 'dist'))).toBe(false)
  })

  it('will not delete a directory that is not a build output', () => {
    const root = fixture()
    const r = release(root, releaseEnv, root)
    expect(r.status).toBe(2)
    expect(r.output).toContain('not a build output')
    expect(existsSync(join(root, 'main.js'))).toBe(true)
  })

  it('passes for the real application', () => {
    const root = fixture()
    const dist = join(root, 'real-app')
    const r = release(appDir, releaseEnv, dist)
    expect(r.status, r.output).toBe(0)
    expect(r.output).toContain('Bundle verification OK')
    expect(r.output).toContain('Weight budget OK')
    expect(existsSync(join(dist, 'sw.js'))).toBe(true)
    // the service worker was generated for the whole app, although the build ran in a temporary folder
    const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
    expect(sw.match(/url:"/g)!.length).toBeGreaterThan(50)
    expect(sw).toContain('url:"index.html"')
  })
})

describe('weight gate', () => {
  it('says to build first when there is no build', () => {
    const r = weigh(join(fixture(), 'dist'))
    expect(r.status).toBe(2)
    expect(r.output).toContain('No build to measure')
    expect(r.output).toContain('npm run build')
    expect(r.output).not.toContain('ENOENT')
  })

  it('does not pass an incomplete build', () => {
    const root = fixture()
    mkdirSync(join(root, 'dist'))
    writeFileSync(
      join(root, 'dist/index.html'),
      '<script type="module" src="/assets/gone.js"></script>',
    )
    const r = weigh(join(root, 'dist'))
    expect(r.status).toBe(2)
    expect(r.output).toContain('Incomplete build')
  })
})
