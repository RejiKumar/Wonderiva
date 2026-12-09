#!/usr/bin/env node
/**
 * Checks a built release bundle (OPS-3): it is for the intended project, carries no secret and no local or
 * dummy value. Needs the same variables as the build (RELEASE_TARGET, RELEASE_PROJECT_REF,
 * VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). Also usable on a retained artifact before a rollback.
 *
 *   node scripts/verify-bundle.mjs [--dist=<directory>]
 *
 * Failures name the rule and the file, never the offending text.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  jwtClaims,
  releaseErrorText,
  validateReleaseEnv,
} from './release-env.mjs'

/** Text that only a local, test or unfinished configuration puts into a bundle. */
const LOCAL_MARKERS = [
  ['a local Supabase address', /(?:127\.0\.0\.1|localhost):5432\d/],
  ['the end-to-end test key', /fake-anon-key/],
  ['a placeholder from .env.example', /YOUR-(?:PROJECT-REF|SUPABASE)/],
  [
    'the in-browser test database',
    /local-staff@example\.invalid|00000000-0000-0000-0000-00000000ad01/,
  ],
]
const SECRET_MARKERS = [
  ['a secret key (sb_secret_)', /sb_secret_[A-Za-z0-9_-]{8,}/],
  [
    'a database connection string with a password',
    /postgres(?:ql)?:\/\/[^\s"'`/:@]+:[^\s"'`/@]+@/,
  ],
  ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
]
const SENSITIVE_NAME =
  /SECRET|SERVICE_ROLE|PASSWORD|TOKEN|PRIVATE|DB_URL|DATABASE_URL/i

function files(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

export function verifyBundle({ distDir, release, env = {} }) {
  if (!existsSync(join(distDir, 'index.html')))
    return ['there is no built app here (index.html is missing)']
  const failures = []
  for (const name of ['sw.js', 'version.json'])
    if (!existsSync(join(distDir, name))) failures.push(`${name} is missing`)

  const sensitive = Object.entries(env).filter(
    ([name, value]) =>
      SENSITIVE_NAME.test(name) &&
      typeof value === 'string' &&
      value.length >= 12,
  )
  let hasUrl = false
  let hasKey = false

  for (const file of files(distDir)) {
    const name = relative(distDir, file).replaceAll('\\', '/')
    const fail = (what) => failures.push(`${name}: ${what}`)
    if (/(?:^|\/)\.env/.test(name)) fail('an environment file is in the build')
    if (/\.(?:wasm|data)$|pglite/i.test(name))
      fail('a file of the in-browser test database is in the build')
    const bytes = readFileSync(file)
    for (const [variable, value] of sensitive)
      if (bytes.includes(value))
        fail(`contains the value of the environment variable ${variable}`)
    // Every file is searched, whatever its name; all the patterns are plain ASCII.
    const text = bytes.toString('utf8')
    for (const [what, pattern] of [...LOCAL_MARKERS, ...SECRET_MARKERS])
      if (pattern.test(text)) fail(`contains ${what}`)
    for (const [, ref] of text.matchAll(
      /\b([a-z]{20})\.supabase\.(?:co|in)\b/g,
    ))
      if (ref !== release.projectRef) {
        fail('names a Supabase project other than RELEASE_PROJECT_REF')
        break
      }
    for (const [token] of text.matchAll(
      /eyJ[A-Za-z0-9_-]{4,}\.eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g,
    ))
      if (token !== release.anonKey) {
        fail(
          jwtClaims(token)?.role === 'service_role'
            ? 'contains a service_role token'
            : 'contains a token other than the configured anon key',
        )
        break
      }
    for (const [key] of text.matchAll(/sb_publishable_[A-Za-z0-9_-]{16,}/g))
      if (key !== release.anonKey) {
        fail('contains a publishable key other than the configured one')
        break
      }
    if (/\.js$/.test(name)) {
      hasUrl ||= text.includes(release.url)
      hasKey ||= text.includes(release.anonKey)
    }
  }
  if (!hasUrl) failures.push('no script contains the configured project URL')
  if (!hasKey) failures.push('no script contains the configured public key')

  const versionFile = join(distDir, 'version.json')
  if (existsSync(versionFile)) {
    let version = null
    try {
      version = JSON.parse(readFileSync(versionFile, 'utf8'))
    } catch {
      failures.push('version.json is not valid JSON')
    }
    if (version) {
      if (version.release !== release.target)
        failures.push('version.json: not built for RELEASE_TARGET')
      if (version.supabaseProjectRef !== release.projectRef)
        failures.push('version.json: not built for RELEASE_PROJECT_REF')
    }
  }
  return failures
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const appDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
  const dist = process.argv.find((a) => a.startsWith('--dist='))?.slice(7)
  const distDir = dist ? resolve(dist) : join(appDir, 'dist')
  const { errors, release } = validateReleaseEnv(process.env)
  if (!release) {
    console.error(releaseErrorText(errors))
    process.exit(2)
  }
  const failures = verifyBundle({ distDir, release, env: process.env })
  if (failures.length) {
    console.error(
      `Bundle verification failed:\n${failures.map((f) => `  - ${f}`).join('\n')}`,
    )
    process.exit(1)
  }
  console.log(
    `Bundle verification OK: ${release.target}, project ${release.projectRef}.`,
  )
}
