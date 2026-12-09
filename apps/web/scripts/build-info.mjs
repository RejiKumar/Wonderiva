/**
 * Build-time version stamp (OPS-4): /version.json says which commit the host serves; the
 * <meta name="wonder-version"> tag in index.html says which commit a running (possibly cached) app is.
 * It holds no secret: commit id, build time, release target and the public project ref.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { BuildEnvError } from './release-env.mjs'

const COMMIT_RE = /^[0-9a-f]{7,40}$/

/** git, without the variables that would point it at another repository. */
function git(cwd, env, args) {
  const own = { ...env }
  for (const name of ['DIR', 'WORK_TREE', 'INDEX_FILE', 'COMMON_DIR'])
    delete own[`GIT_${name}`]
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd,
    env: own,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
    .split('\n')
    .filter(Boolean)
}
const attempt = (run) => {
  try {
    return run()
  } catch {
    return null
  }
}
const hasGitEntry = (dir) =>
  existsSync(join(dir, '.git')) ||
  (dirname(dir) !== dir && hasGitEntry(dirname(dir)))

/**
 * The checked-out commit and the files that are not part of it:
 *  - changed or staged tracked files;
 *  - untracked files not ignored by a .gitignore of the project (personal and clone-only ignore lists
 *    and display settings do not count);
 *  - every untracked file under the app's public/ folder, ignored or not: all of it is published.
 * `files` is null when it cannot be told; `unreadable` says that there is a checkout all the same.
 */
export function readTree(root, env) {
  const top = attempt(() => git(root, env, ['rev-parse', '--show-toplevel']))
  if (!top)
    return { head: null, files: null, unreadable: hasGitEntry(resolve(root)) }
  const head =
    attempt(() =>
      git(root, env, ['rev-parse', '--verify', '--quiet', 'HEAD']),
    )?.[0] ?? null
  const files = attempt(() => [
    ...git(top[0], env, ['status', '--porcelain', '--untracked-files=no']).map(
      (line) => line.slice(3),
    ),
    ...git(top[0], env, [
      'ls-files',
      '--others',
      '--exclude-per-directory=.gitignore',
    ]),
    ...git(root, env, ['ls-files', '--others', '--full-name', '--', 'public']),
  ])
  return {
    head,
    files: files && [...new Set(files)].sort(),
    unreadable: !files,
  }
}

/**
 * Chooses the commit id to record. A release must be traceable: it needs a commit, an explicit
 * RELEASE_COMMIT must agree with the checkout, and production refuses anything uncommitted.
 */
export function decideCommit({ declared, head, dirty, target, files = [] }) {
  if (target && declared) {
    if (!COMMIT_RE.test(declared))
      throw new BuildEnvError(
        'RELEASE_COMMIT must be a commit id (7 to 40 hexadecimal characters).',
      )
    if (head && !head.startsWith(declared))
      throw new BuildEnvError(
        'RELEASE_COMMIT is not the commit that is checked out.',
      )
  }
  const commit = head ?? (target ? declared : null) ?? null
  if (target && !commit)
    throw new BuildEnvError(
      'A release needs a commit id: build from a git checkout, or set RELEASE_COMMIT.',
    )
  if (target === 'production' && dirty)
    throw new BuildEnvError(
      `A production release cannot be built with uncommitted changes. Commit or remove them first.${listFiles(files)}`,
    )
  return { commit: commit ?? 'unknown', uncommittedChanges: dirty }
}
const listFiles = (files) =>
  files.length
    ? `\n${files
        .slice(0, 20)
        .map((f) => `  - ${f}`)
        .join(
          '\n',
        )}${files.length > 20 ? `\n  and ${files.length - 20} more` : ''}`
    : ''

export function readCommit(root, env, target) {
  const tree = readTree(root, env)
  if (target === 'production' && tree.unreadable)
    throw new BuildEnvError(
      'A production release cannot be built: git cannot read this checkout, so uncommitted changes cannot be ruled out.',
    )
  const files = tree.files ?? []
  return {
    ...decideCommit({
      declared: env.RELEASE_COMMIT || null,
      head: tree.head,
      // null: not a checkout, so nothing can be said about local changes
      dirty: tree.files ? files.length > 0 : null,
      target,
      files,
    }),
    files,
    listed: listFiles(files),
  }
}

export function buildInfo({ env, release }) {
  let root
  let info
  return {
    name: 'wonder-build-info',
    apply: 'build',
    configResolved(config) {
      root = config.root
    },
    buildStart() {
      if (info) return
      const { commit, uncommittedChanges, listed } = readCommit(
        root,
        env,
        release?.target ?? null,
      )
      info = {
        service: 'wonder-web',
        commit,
        uncommittedChanges,
        builtAt: new Date().toISOString(),
        release: release?.target ?? null,
        supabaseProjectRef: release?.projectRef ?? null,
      }
      if (release && uncommittedChanges)
        this.warn(
          `building a staging release with uncommitted changes (recorded in version.json)${listed}`,
        )
    },
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { name: 'wonder-version', content: info.commit.slice(0, 12) },
        injectTo: 'head',
      },
    ],
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify(info, null, 2)}\n`,
      })
    },
  }
}
