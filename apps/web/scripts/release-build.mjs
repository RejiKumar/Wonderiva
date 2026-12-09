#!/usr/bin/env node
/**
 * The release build (OPS-3, OPS-8). The only path to a deployable bundle, in this order:
 *   remove the old output -> check the arguments and variables -> build into a temporary folder ->
 *   verify the bundle -> weight budget -> move the folder to the output.
 * The output directory gets its index.html only after every check has passed, so a failed or interrupted
 * run leaves nothing that can be deployed.
 *
 *   npm run build:release            (with the variables of docs/release-runbook.md "Build")
 *
 * Options, for tests: --root=<app directory to build> --out=<output directory>
 * It contacts no server and deploys nothing.
 */
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  migrationProblem,
  newestMigration,
  releaseErrorText,
  validateReleaseEnv,
  viteVariableNames,
} from './release-env.mjs'
import { verifyBundle } from './verify-bundle.mjs'

const appDir = resolve(fileURLToPath(new URL('..', import.meta.url)))
const args = process.argv.slice(2)
const option = (name) =>
  args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const stop = (message, code) => {
  console.error(message)
  process.exit(code)
}

// An empty value would mean the current directory: nothing at all is touched.
if (args.some((a) => /^--(root|out)=$/.test(a)))
  stop('An option has no value. Nothing was removed or built.', 2)
const unknown = args.filter((a) => !/^--(root|out)=./.test(a))
const root = resolve(option('root') ?? appDir)
// With an argument it does not understand, a named output is not trusted: only the default one is cleared.
const out = resolve(
  (unknown.length ? undefined : option('out')) ?? join(root, 'dist'),
)

// Only ever delete a directory that is empty or looks like a built app, and never one holding sources.
const inside = (parent, child) => {
  const path = relative(parent, child)
  return !path.startsWith('..') && !isAbsolute(path)
}
function refuseUnlessDisposable() {
  if (!existsSync(out)) return
  const entries = readdirSync(out)
  const holdsSources =
    inside(out, root) ||
    inside(out, appDir) ||
    entries.some((e) => ['.git', 'package.json', 'src'].includes(e))
  const looksBuilt =
    !entries.length ||
    ['index.html', 'assets', 'version.json', 'sw.js'].some((e) =>
      entries.includes(e),
    )
  if (holdsSources || !looksBuilt)
    stop('Refusing to use that output directory: it is not a build output.', 2)
}
/** index.html goes first: whatever cannot be removed afterwards can no longer serve the app. */
function removeOutput() {
  refuseUnlessDisposable()
  try {
    rmSync(join(out, 'index.html'), { force: true })
    rmSync(out, { recursive: true, force: true })
  } catch (error) {
    const left = existsSync(join(out, 'index.html'))
      ? 'THE OLD APP IS STILL THERE.'
      : 'Its index.html is gone.'
    stop(
      `The old output could not be removed (${error.code}): is it open in another program? ${left} Do not deploy it.\n  ${out}`,
      1,
    )
  }
}
removeOutput() // an older build must not survive a failed release, whatever the reason

if (unknown.length) stop('Unknown argument. Only --root= and --out= exist.', 2)
const { errors, release } = validateReleaseEnv(process.env)
if (!release) stop(releaseErrorText(errors), 2)

// The migration gate: a release is built only for a project that has this commit's migrations (PD-4).
const migrations = newestMigration(resolve(appDir, '../../supabase/migrations'))
const notReady = migrationProblem(process.env, migrations)
if (notReady) stop(releaseErrorText([notReady]), 2)

// Built and checked here (ignored by git, on the same drive as the default output), then moved.
const stagingParent = resolve(
  appDir,
  '../../node_modules/.cache/wonder-release',
)
mkdirSync(stagingParent, { recursive: true })
const staging = mkdtempSync(join(stagingParent, 'build-'))
process.on('exit', () => rmSync(staging, { recursive: true, force: true }))

// The child gets exactly the release variables: nothing else with the VITE_ prefix can follow it in.
const childEnv = { ...process.env }
for (const name of viteVariableNames(childEnv)) delete childEnv[name]
childEnv.VITE_SUPABASE_URL = release.url
childEnv.VITE_SUPABASE_ANON_KEY = release.anonKey
childEnv.NODE_ENV = 'production'
childEnv.WONDER_RELEASE_OUTDIR = staging

const step = (label, args) => {
  console.log(`\n== ${label}`)
  const result = spawnSync(process.execPath, args, {
    cwd: appDir,
    env: childEnv,
    stdio: 'inherit',
  })
  if (result.status !== 0)
    stop(`\nRelease stopped: ${label} failed. Nothing was published.`, 1)
}

const require = createRequire(import.meta.url)
const vitePackage = require.resolve('vite/package.json')
const viteBin = join(
  dirname(vitePackage),
  JSON.parse(readFileSync(vitePackage, 'utf8')).bin.vite,
)

console.log(
  `Release build: ${release.target}, project ${release.projectRef}, the newest migration of this commit is ${migrations}, stated as verified on the project. No .env file is read.`,
)
step('build', [
  viteBin,
  'build',
  root,
  '--config',
  join(appDir, 'vite.config.ts'),
  '--mode',
  'production',
  '--outDir',
  staging,
  '--emptyOutDir',
])

console.log('\n== verify bundle')
const failures = verifyBundle({ distDir: staging, release, env: process.env })
if (failures.length)
  stop(
    `Bundle verification failed:\n${failures.map((f) => `  - ${f}`).join('\n')}\nNothing was published.`,
    1,
  )
console.log('Bundle verification OK.')

step('weight budget', [
  join(appDir, 'scripts/measure-weight.mjs'),
  `--dist=${staging}`,
])

/** Moves the checked build to the output. If it cannot be moved, copies it with index.html last. */
function publish() {
  // Whatever has appeared at the output since the start was never checked: it goes, or the release stops.
  removeOutput()
  mkdirSync(dirname(out), { recursive: true })
  try {
    renameSync(staging, out)
  } catch (error) {
    // Another drive, or a scanner holding a new file open on Windows.
    if (!['EXDEV', 'EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
    const index = join(staging, 'index.html')
    // Fails if the output exists again: checked files are never mixed with others.
    mkdirSync(out)
    cpSync(staging, out, { recursive: true, filter: (from) => from !== index })
    copyFileSync(index, join(out, 'index.html.partial'))
    renameSync(join(out, 'index.html.partial'), join(out, 'index.html'))
  }
}
publish()

const version = JSON.parse(readFileSync(join(out, 'version.json'), 'utf8'))
console.log(
  `\nRelease build ready (not deployed).\n  target:  ${release.target}\n  project: ${release.projectRef}\n  commit:  ${version.commit}${version.uncommittedChanges ? ' + uncommitted changes' : ''}\n  output:  ${out}`,
)
