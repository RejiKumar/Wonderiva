/**
 * Which configuration values may reach the client bundle (OPS-3, SEC-5). Used by vite.config.ts and by the
 * release scripts, so there is one set of rules. Rules in words: docs/release-runbook.md "Build".
 *
 * No message built here ever contains the value of a variable: only variable names and fixed text.
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseEnv } from 'node:util'

export const RELEASE_TARGETS = ['staging', 'production']
/** The only VITE_ variables a release build accepts. Everything with that prefix ends up in public code. */
export const RELEASE_VARIABLES = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']
export const PROJECT_REF_RE = /^[a-z]{20}$/
const URL_RE = /^https:\/\/([a-z]{20})\.supabase\.co\/?$/
const PUBLISHABLE_RE = /^sb_publishable_[A-Za-z0-9_-]{16,}$/
const JWT_RE = /^eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

export class BuildEnvError extends Error {
  constructor(message) {
    super(message)
    this.name = 'BuildEnvError'
  }
}

/** Names that Vite would expose, in any letter case (Windows names are case-insensitive). */
export function viteVariableNames(env) {
  return Object.keys(env)
    .filter((name) => /^vite_/i.test(name))
    .sort()
}

/** The claims of a JSON web token, or null. The signature is not checked. */
export function jwtClaims(token) {
  if (!JWT_RE.test(token)) return null
  try {
    const claims = JSON.parse(
      Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
    )
    return claims && typeof claims === 'object' ? claims : null
  } catch {
    return null
  }
}

/** Why `value` may not be shipped as the public API key of project `ref`, or null when it may. */
export function publicKeyProblem(value, ref) {
  if (/sb_secret_/i.test(value))
    return 'is a secret key (sb_secret_). A secret key must never be built into the app; revoke it if it was exposed.'
  const claims = jwtClaims(value)
  if (claims) {
    if (claims.role !== 'anon')
      return 'is a token whose role is not "anon" (for example a service_role key). It must never be built into the app; rotate it if it was exposed.'
    if (claims.ref !== ref)
      return 'is an anon key that does not name the project in RELEASE_PROJECT_REF.'
    return null
  }
  if (PUBLISHABLE_RE.test(value)) return null
  return 'is neither a publishable key (sb_publishable_...) nor an anon key (JSON web token).'
}

/** Checks the explicitly supplied release variables. `release` is null when anything is wrong. */
export function validateReleaseEnv(env) {
  const errors = []
  const target = env.RELEASE_TARGET ?? ''
  const projectRef = env.RELEASE_PROJECT_REF ?? ''
  const url = env.VITE_SUPABASE_URL ?? ''
  const anonKey = env.VITE_SUPABASE_ANON_KEY ?? ''

  if (!target) errors.push('RELEASE_TARGET is missing (staging or production).')
  else if (!RELEASE_TARGETS.includes(target))
    errors.push('RELEASE_TARGET must be exactly "staging" or "production".')

  const refOk = PROJECT_REF_RE.test(projectRef)
  if (!projectRef)
    errors.push(
      'RELEASE_PROJECT_REF is missing (the 20-letter ref of the project this release is for).',
    )
  else if (!refOk)
    errors.push('RELEASE_PROJECT_REF must be 20 lower-case letters.')

  if (!url) errors.push('VITE_SUPABASE_URL is missing.')
  else {
    const match = URL_RE.exec(url)
    if (!match)
      errors.push(
        'VITE_SUPABASE_URL must be https://<project ref>.supabase.co with no port, path, query or credentials.',
      )
    else if (refOk && match[1] !== projectRef)
      errors.push(
        'VITE_SUPABASE_URL points at a different project than RELEASE_PROJECT_REF.',
      )
  }

  if (!anonKey) errors.push('VITE_SUPABASE_ANON_KEY is missing.')
  else {
    const problem = publicKeyProblem(anonKey, projectRef)
    if (problem) errors.push(`VITE_SUPABASE_ANON_KEY ${problem}`)
  }

  for (const name of viteVariableNames(env)) {
    if (RELEASE_VARIABLES.includes(name)) continue
    errors.push(
      name.toUpperCase() === 'VITE_DATA_SOURCE'
        ? `${name} must not be set for a release: it selects the in-browser test database. Unset it.`
        : `Unexpected variable ${name}: a release accepts only ${RELEASE_VARIABLES.join(' and ')}. Unset it.`,
    )
  }

  if (env.NODE_ENV && env.NODE_ENV !== 'production')
    errors.push('NODE_ENV must be unset or "production" for a release.')

  return {
    errors,
    release: errors.length
      ? null
      : { target, projectRef, url: url.replace(/\/$/, ''), anonKey },
  }
}

export const releaseErrorText = (errors) =>
  `Release configuration refused:\n${errors.map((e) => `  - ${e}`).join('\n')}\nSee docs/release-runbook.md "Build".`

/**
 * The migration gate (OPS-9, PD-4). The application reads `parents.language_selected_at` (migration 9), so a
 * release must not be built for a project that lacks the migrations this commit contains. A script cannot see
 * the hosted database from here, so the operator states what was verified on the TARGET project: the version of
 * the newest migration applied and checked there. The build refuses a missing, malformed or older statement.
 * The statement is a promise made by a person, recorded in the release record; it is not proof.
 */
export const MIGRATION_VARIABLE = 'RELEASE_MIGRATIONS_VERIFIED'
const MIGRATION_FILE_RE = /^(\d{14})_[a-z0-9_]+\.sql$/

/** The version (14 digits) of the newest migration file in `directory`, or null when there is none. */
export function newestMigration(directory) {
  const versions = readdirSync(directory)
    .map((name) => MIGRATION_FILE_RE.exec(name)?.[1])
    .filter(Boolean)
    .sort()
  return versions.at(-1) ?? null
}

/** Why this release may not be built for the project, or null. Never repeats the supplied value. */
export function migrationProblem(env, newest) {
  if (!newest)
    return 'No migration file was found in supabase/migrations, so the release cannot say what the project needs.'
  const stated = env[MIGRATION_VARIABLE] ?? ''
  const how = `Apply every migration to the target project, run the checks of docs/deployment.md, then set ${MIGRATION_VARIABLE} to ${newest} (the newest migration of this commit).`
  if (!stated) return `${MIGRATION_VARIABLE} is missing. ${how}`
  if (!/^\d{14}$/.test(stated))
    return `${MIGRATION_VARIABLE} must be a 14-digit migration version. ${how}`
  // The same width, so comparing as text is comparing as numbers. A newer project than this commit is fine
  // (an older build for a rollback); an older one is not.
  if (stated < newest)
    return `${MIGRATION_VARIABLE} names an older migration than this commit contains. ${how}`
  return null
}

export const RELEASE_COMMAND_ONLY =
  'Release variables are used only by "npm run build:release", which checks the output before it appears in "dist". Unset RELEASE_TARGET for any other build.'

/**
 * A path as the file system would treat it, for comparing only: links resolved, and letter case and
 * trailing dots or spaces ignored (Windows opens "Dist." as "dist"). It errs towards "the same".
 */
export function comparablePath(path) {
  const trimmed = resolve(path)
    .split(/[\\/]/)
    .map((part, i) => (i === 0 ? part : part.replace(/[. ]+$/, '')))
    .join('/')
  let existing = resolve(trimmed || '/')
  const rest = []
  while (!existsSync(existing) && dirname(existing) !== existing) {
    rest.unshift(basename(existing))
    existing = dirname(existing)
  }
  if (existsSync(existing)) existing = realpathSync.native(existing)
  return [existing, ...rest]
    .join('/')
    .replaceAll('\\', '/')
    .replace(/\/+$/, '')
    .toLowerCase()
}

/** Whether writing to `outDir` writes into `directory`. */
export function writesInto(outDir, directory) {
  const out = comparablePath(outDir)
  const target = comparablePath(directory)
  return out === target || out.startsWith(`${target}/`)
}

/**
 * Decides what a Vite run may read.
 *  - dev server, tests, preview: unchanged (Vite reads the .env files of the mode).
 *  - `build --mode e2e`: no .env files; the committed .env.e2e plus the process variables (test build only).
 *    Refused when RELEASE_TARGET is set.
 *  - every other build: never any .env file. With RELEASE_TARGET it must pass the release checks (and
 *    vite.config.ts then accepts only the staging folder of the release command); without it, no VITE_
 *    variable at all (an unconfigured verification build).
 */
export function planBuild({ command, mode, env }) {
  if (command !== 'build')
    return { readEnvFiles: true, e2e: false, release: null }
  if (mode === 'e2e') {
    if (env.RELEASE_TARGET)
      throw new BuildEnvError(
        'The e2e build is a test build and takes no release variables: unset RELEASE_TARGET.',
      )
    return { readEnvFiles: false, e2e: true, release: null }
  }
  if (env.RELEASE_TARGET) {
    if (mode !== 'production')
      throw new BuildEnvError('A release must be built in mode "production".')
    const { errors, release } = validateReleaseEnv(env)
    if (!release)
      throw new BuildEnvError(
        `${releaseErrorText(errors)}\n${RELEASE_COMMAND_ONLY}`,
      )
    return { readEnvFiles: false, e2e: false, release }
  }
  const found = viteVariableNames(env)
  if (found.length)
    throw new BuildEnvError(
      `A plain build takes no VITE_ variables, but these are set: ${found.join(', ')}.\n` +
        'For a deployable build use "npm run build:release" (docs/release-runbook.md "Build"). ' +
        'For an unconfigured verification build, unset them.',
    )
  return { readEnvFiles: false, e2e: false, release: null }
}

/** The VITE_ values of the committed apps/web/.env.e2e that the process does not already set. */
export function e2eFileValues(appDir, env) {
  const file = join(appDir, '.env.e2e')
  if (!existsSync(file)) return {}
  return Object.fromEntries(
    Object.entries(parseEnv(readFileSync(file, 'utf8'))).filter(
      ([name]) => name.startsWith('VITE_') && env[name] === undefined,
    ),
  )
}
