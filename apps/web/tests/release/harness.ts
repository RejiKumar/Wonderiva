import { spawnSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'

export const appDir = resolve(__dirname, '../..')
export const configFile = join(appDir, 'vite.config.ts')

const require = createRequire(import.meta.url)
const vitePackage = require.resolve('vite/package.json')
const viteBin = join(
  dirname(vitePackage),
  (
    JSON.parse(readFileSync(vitePackage, 'utf8')) as {
      bin: { vite: string }
    }
  ).bin.vite,
)

// Invented values only. None of them belongs to any project.
export const REF = 'abcdefghijklmnopqrst'
export const OTHER_REF = 'zyxwvutsrqponmlkjihg'
export const URL = `https://${REF}.supabase.co`
export const KEY = 'sb_publishable_InventedForTests0000_abcd1234'
export const jwt = (claims: Record<string, unknown>) =>
  [{ alg: 'HS256', typ: 'JWT' }, claims]
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
    .concat('InventedSignature_000000')
    .join('.')

/** The newest migration of this commit, as a release statement would give it (OPS-9). */
export const NEWEST_MIGRATION = readdirSync(
  resolve(appDir, '../../supabase/migrations'),
)
  .map((name) => /^(\d{14})_/.exec(name)?.[1])
  .filter((v): v is string => !!v)
  .sort()
  .at(-1)!

export const releaseEnv = {
  RELEASE_MIGRATIONS_VERIFIED: NEWEST_MIGRATION,
  RELEASE_TARGET: 'staging',
  RELEASE_PROJECT_REF: REF,
  VITE_SUPABASE_URL: URL,
  VITE_SUPABASE_ANON_KEY: KEY,
}

/** This process's environment without anything that could steer a build, plus `extra`. */
export function cleanEnv(extra: Record<string, string> = {}) {
  const env: Record<string, string | undefined> = { ...process.env }
  for (const name of Object.keys(env))
    if (
      /^(vite|release_|vitest|wonder_|git_)|^(node_env|mode|dev|prod|test)$/i.test(
        name,
      )
    )
      delete env[name]
  return { ...env, ...extra } as NodeJS.ProcessEnv
}

export function node(args: string[], extra: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, args, {
    cwd: appDir,
    env: cleanEnv(extra),
    encoding: 'utf8',
  })
  return { status: r.status, output: `${r.stdout}\n${r.stderr}` }
}

/** The command people run, with the repository's own configuration, on another app directory. */
export const vite = (
  root: string,
  args: string[] = [],
  extra: Record<string, string> = {},
) =>
  node(
    [viteBin, 'build', root, '--config', configFile, '--emptyOutDir', ...args],
    extra,
  )

const fixtures: string[] = []
// Under node_modules: ignored by git, prettier and eslint, also when a run is interrupted (L-7).
const fixtureHome = resolve(
  appDir,
  '../../node_modules/.cache/wonder-release-tests',
)

/** A tiny app that puts the given variables into its bundle. */
export function fixture(files: Record<string, string> = {}) {
  mkdirSync(fixtureHome, { recursive: true })
  const root = mkdtempSync(join(fixtureHome, 'app-'))
  fixtures.push(root)
  const all: Record<string, string> = {
    'index.html':
      '<!doctype html><html lang="en"><head><title>fixture</title></head><body><script type="module" src="/main.js"></script></body></html>\n',
    'main.js': `globalThis.fixture = [
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  import.meta.env.VITE_DATA_SOURCE,
  import.meta.env.VITE_FIXTURE_EXTRA,
]\n`,
    ...files,
  }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

export const removeFixtures = () => {
  for (const root of fixtures.splice(0))
    rmSync(root, { recursive: true, force: true })
}

/** Every built file as one string. */
export const built = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => readFileSync(join(e.parentPath, e.name), 'utf8'))
    .join('\n')

/** Which of the markers appear in the build (a list, so a failure never prints the bundle). */
export const found = (dir: string, markers: string[]) => {
  const text = built(dir)
  return markers.filter((m) => text.includes(m))
}
