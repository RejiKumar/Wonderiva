import { spawn, spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { e2eFileValues } from '../../scripts/release-env.mjs'
import {
  appDir,
  cleanEnv,
  fixture,
  found,
  node,
  REF,
  releaseEnv,
  removeFixtures,
  URL,
  vite,
} from './harness'

// OPS-3, second round: ways a release could still go wrong.
afterAll(removeFixtures)

const releaseScript = join(appDir, 'scripts/release-build.mjs')
const release = (
  root: string,
  extra: Record<string, string> = releaseEnv,
  args: string[] = [],
  imports: string[] = [],
) => node([...imports, releaseScript, `--root=${root}`, ...args], extra)
const deployable = (root: string) => existsSync(join(root, 'dist/index.html'))
/** A directory that looks like the output of an earlier build. */
function stale(root: string) {
  mkdirSync(join(root, 'dist/assets'), { recursive: true })
  writeFileSync(join(root, 'dist/index.html'), 'earlier build')
  writeFileSync(join(root, 'dist/assets/old.js'), '1')
  return root
}

describe('a failed or interrupted release leaves nothing to deploy (L-2)', () => {
  const faults = pathToFileURL(join(__dirname, 'faults.mjs')).href
  const faulty = (root: string, fault: string) =>
    release(
      root,
      { ...releaseEnv, RELEASE_TEST_FAULT: fault },
      [],
      ['--import', faults],
    )

  it.each([['--verbose'], ['--mode', 'staging'], ['--out', 'somewhere']])(
    'an unknown argument (%s)',
    (...args) => {
      const root = stale(fixture())
      const r = release(root, releaseEnv, args)
      expect(r.status).toBe(2)
      expect(r.output).toContain('Unknown argument')
      expect(deployable(root)).toBe(false)
    },
  )

  it.each([
    'die-after-step-1',
    'throw-after-step-1',
    'die-after-step-2',
    'throw-after-step-2',
  ])('the process stops: %s', (fault) => {
    const root = stale(fixture())
    const r = faulty(root, fault)
    expect(r.status, r.output).not.toBe(0)
    expect(deployable(root)).toBe(false)
  })

  it('an output on another drive is still complete, with index.html', () => {
    const root = fixture()
    const r = faulty(root, 'cross-device')
    expect(r.status, r.output).toBe(0)
    for (const file of ['index.html', 'sw.js', 'version.json', 'assets'])
      expect(existsSync(join(root, 'dist', file)), file).toBe(true)
  })

  it('a copy to another drive that stops part-way has no index.html', () => {
    const root = fixture()
    const r = faulty(root, 'cross-device-die-before-index')
    expect(r.status, r.output).not.toBe(0)
    expect(existsSync(join(root, 'dist/version.json'))).toBe(true) // copied
    expect(deployable(root)).toBe(false)
  })

  it('an old output held open by another process loses its index.html', async () => {
    const root = stale(fixture())
    // On Windows a directory that is some process's working directory cannot be removed.
    const holder = spawn(
      process.execPath,
      ['-e', "process.stdout.write('ready'); process.stdin.resume()"],
      { cwd: join(root, 'dist/assets'), stdio: ['pipe', 'pipe', 'ignore'] },
    )
    const closed = new Promise((done) => holder.once('close', done))
    try {
      await new Promise((ready) => holder.stdout.once('data', ready))
      const r = release(root, {})
      expect(r.status).not.toBe(0)
      expect(deployable(root)).toBe(false)
      const next = release(root)
      if (next.status === 0)
        expect(
          readFileSync(join(root, 'dist/index.html'), 'utf8'),
        ).not.toContain('earlier build')
      else expect(deployable(root)).toBe(false)
    } finally {
      holder.kill()
      await closed
    }
  })
})

describe('only the release output is ever removed or filled (second review)', () => {
  const faults = pathToFileURL(join(__dirname, 'faults.mjs')).href
  const during = (root: string, fault: string) =>
    release(
      root,
      {
        ...releaseEnv,
        RELEASE_TEST_FAULT: fault,
        RELEASE_TEST_OUT: join(root, 'dist'),
      },
      [],
      ['--import', faults],
    )
  /** The script run from inside `cwd`, as a person in that folder would. */
  const from = (cwd: string, args: string[]) =>
    spawnSync(process.execPath, [releaseScript, ...args], {
      cwd,
      env: cleanEnv(releaseEnv),
      encoding: 'utf8',
    })
  /** Somebody else's folder that happens to look like a build. */
  const unrelated = () =>
    fixture({ 'index.html': 'not ours', 'dist/index.html': 'not ours either' })
  const intact = (root: string) => {
    expect(readFileSync(join(root, 'index.html'), 'utf8')).toBe('not ours')
    expect(readFileSync(join(root, 'dist/index.html'), 'utf8')).toBe(
      'not ours either',
    )
  }

  it('an unknown argument never removes a named output', () => {
    const root = stale(fixture())
    const other = unrelated()
    const r = release(root, releaseEnv, [`--out=${other}`, '--dry-run'])
    expect(r.status).toBe(2)
    intact(other)
    expect(deployable(root)).toBe(false)
  })
  it.each([['--out='], ['--root=']])(
    'an option without a value (%s) removes nothing',
    (option) => {
      const root = stale(fixture())
      const here = unrelated()
      const args = option === '--out=' ? [`--root=${root}`, option] : [option]
      const r = from(here, args)
      expect(r.status).toBe(2)
      intact(here)
    },
  )
  it('an output written during the build is replaced, not merged', () => {
    const root = fixture()
    const r = during(root, 'foreign-output-after-checks')
    expect(r.status, r.output).toBe(0)
    expect(existsSync(join(root, 'dist/assets/foreign.js'))).toBe(false)
    expect(readFileSync(join(root, 'dist/index.html'), 'utf8')).not.toBe(
      'unchecked',
    )
  })
  it('sources that appear at the output during the build are left alone', () => {
    const root = fixture()
    const r = during(root, 'sources-appear-after-checks')
    expect(r.status, r.output).not.toBe(0)
    expect(existsSync(join(root, 'dist/package.json'))).toBe(true)
    expect(deployable(root)).toBe(false)
  })
  it('a copy never goes into an output that already exists', () => {
    const root = fixture()
    const r = during(root, 'cross-device-foreign-output')
    expect(r.status, r.output).not.toBe(0)
    expect(r.output).not.toContain('Release build ready')
    expect(deployable(root)).toBe(false)
  })
})

describe('release variables only through the release command (L-3)', () => {
  it.each<[string, (root: string) => Record<string, string>]>([
    ['a direct build', () => releaseEnv],
    [
      'a left-over marker for another directory',
      (root) => ({
        ...releaseEnv,
        WONDER_RELEASE_OUTDIR: join(root, 'elsewhere'),
      }),
    ],
    [
      'a marker naming dist itself',
      (root) => ({ ...releaseEnv, WONDER_RELEASE_OUTDIR: join(root, 'dist') }),
    ],
    ['only a left-over target', () => ({ RELEASE_TARGET: 'staging' })],
  ])('refuses %s and does not write dist', (_, env) => {
    const root = stale(fixture())
    const r = vite(root, [], env(root))
    expect(r.status, r.output).not.toBe(0)
    expect(r.output).toContain('build:release')
    expect(readFileSync(join(root, 'dist/index.html'), 'utf8')).toBe(
      'earlier build',
    )
  })
})

describe('the test build cannot reach the release directory (L-1)', () => {
  const root = fixture()
  mkdirSync(join(root, 'dist'))
  symlinkSync(join(root, 'dist'), join(root, 'linked'), 'junction')
  const full = resolve(root, 'Dist')
  const otherDrive =
    full[0] === full[0]!.toLowerCase()
      ? full[0]!.toUpperCase() + full.slice(1)
      : full[0]!.toLowerCase() + full.slice(1)

  it.each([
    'Dist',
    'DIST',
    'dIsT/',
    'dist/sub',
    './Dist/deeper/still',
    'dist.',
    'dist./sub',
    'linked',
    'linked/sub',
    process.platform === 'win32' ? otherDrive : full,
  ])('--outDir %s', (outDir) => {
    const r = vite(root, ['--mode', 'e2e', '--outDir', outDir])
    expect(r.status, r.output).not.toBe(0)
    expect(r.output).toContain('dist-e2e')
    expect(readdirSync(join(root, 'dist'))).toEqual([])
  })
  it('refuses release variables', () => {
    const r = vite(root, ['--mode', 'e2e', '--outDir', 'out'], releaseEnv)
    expect(r.status).not.toBe(0)
    expect(r.output).toContain('RELEASE_TARGET')
    expect(existsSync(join(root, 'out/index.html'))).toBe(false)
  })
  it('still builds into its own directory', () => {
    const r = vite(root, ['--mode', 'e2e', '--outDir', 'dist-e2e'])
    expect(r.status, r.output).toBe(0)
  })
})

// M-3: through the real release command, on a throwaway repository inside the fixture (no commit is made:
// the commit id is declared, and files are ignored, untracked or only staged).
describe('a production release refuses what is not committed (M-3)', () => {
  const COMMIT = '0123456789abcdef0123456789abcdef01234567'
  const production = {
    ...releaseEnv,
    RELEASE_TARGET: 'production',
    RELEASE_COMMIT: COMMIT,
  }
  const git = (root: string, ...args: string[]) =>
    expect(
      spawnSync('git', args, { cwd: root, env: cleanEnv() }).status,
      `git ${args.join(' ')}`,
    ).toBe(0)
  function repository(ignored: string[], files: Record<string, string> = {}) {
    const root = fixture({ ...files, '.gitignore': `${ignored.join('\n')}\n` })
    git(root, 'init', '--quiet')
    return root
  }
  const listed = ['.gitignore', 'index.html', 'main.js']
  const version = (root: string) =>
    JSON.parse(readFileSync(join(root, 'dist/version.json'), 'utf8')) as {
      commit: string
      uncommittedChanges: boolean
    }
  function refuses(root: string, file: string, extra = {}) {
    const r = release(root, { ...production, ...extra })
    expect(r.status, r.output).not.toBe(0)
    expect(r.output).toContain('uncommitted')
    expect(r.output).toContain(file)
    expect(deployable(root)).toBe(false)
  }

  it('builds when there is nothing uncommitted', () => {
    const root = repository(['*'])
    const r = release(root, production)
    expect(r.status, r.output).toBe(0)
    expect(version(root)).toMatchObject({
      commit: COMMIT,
      uncommittedChanges: false,
    })
  })
  it('an untracked file', () => {
    refuses(repository(listed, { 'extra.js': '1' }), 'extra.js')
  })
  it('an untracked file that the personal git configuration hides', () => {
    const root = repository([...listed, 'personal-ignore'], {
      'extra.js': '1',
      'personal-ignore': 'extra.js\n',
    })
    // the same settings a user's configuration file would hold, given to git through its environment
    refuses(root, 'extra.js', {
      GIT_CONFIG_COUNT: '2',
      GIT_CONFIG_KEY_0: 'status.showUntrackedFiles',
      GIT_CONFIG_VALUE_0: 'no',
      GIT_CONFIG_KEY_1: 'core.excludesFile',
      GIT_CONFIG_VALUE_1: join(root, 'personal-ignore'),
    })
  })
  it('an untracked file hidden by the clone’s own exclude list', () => {
    const root = repository(listed, { 'extra.js': '1' })
    writeFileSync(join(root, '.git/info/exclude'), 'extra.js\n')
    refuses(root, 'extra.js')
  })
  it('a staged change', () => {
    const root = repository(['*'])
    git(root, 'add', '--force', 'main.js')
    refuses(root, 'main.js')
  })
  it('an ignored file under public/, which would be published', () => {
    const root = repository(['*'], { 'public/notes.local': 'private notes' })
    refuses(root, 'public/notes.local')
  })
  it('staging builds it and records the fact', () => {
    const root = repository(['*'], { 'public/notes.local': 'private notes' })
    const r = release(root, { ...releaseEnv, RELEASE_COMMIT: COMMIT })
    expect(r.status, r.output).toBe(0)
    expect(version(root).uncommittedChanges).toBe(true)
    expect(r.output).toContain('public/notes.local')
  })
  it('a checkout that git cannot read', () => {
    const root = fixture({ '.git': 'gitdir: ./nowhere\n' })
    const r = release(root, production)
    expect(r.status, r.output).not.toBe(0)
    expect(r.output).toContain('cannot')
    expect(deployable(root)).toBe(false)
  })
})

describe('checks that must not silently disappear (L-6)', () => {
  const synthetic = (extra: Record<string, string> = {}) => {
    const root = fixture({
      'out/index.html': '<!doctype html>',
      'out/sw.js': '',
      'out/version.json': JSON.stringify({
        release: 'staging',
        supabaseProjectRef: REF,
      }),
      'out/assets/app.js': `const u="${URL}",k="${releaseEnv.VITE_SUPABASE_ANON_KEY}"`,
      ...extra,
    })
    return join(root, 'out')
  }
  const verify = (dist: string, env: Record<string, string> = releaseEnv) =>
    node([join(appDir, 'scripts/verify-bundle.mjs'), `--dist=${dist}`], env)

  it('the verify command reports through its exit code', () => {
    const good = verify(synthetic())
    expect(good.status, good.output).toBe(0)
    const bad = verify(synthetic({ 'out/x.js': '"fake-anon-key-for-e2e"' }))
    expect(bad.status).toBe(1)
    expect(bad.output).toContain('verification failed')
    expect(verify(synthetic(), {}).status).toBe(2)
  })
  it('the cached app answers for neither status file', () => {
    const root = fixture()
    expect(release(root).status).toBe(0)
    const sw = readFileSync(join(root, 'dist/sw.js'), 'utf8')
    for (const name of ['health\\.json', 'version\\.json'])
      expect(sw.includes(name), name).toBe(true)
  })
  it('a value of the process wins over .env.e2e', () => {
    const root = fixture({ '.env.e2e': 'VITE_A=file\nVITE_B=file\n' })
    expect(e2eFileValues(root, { VITE_A: 'process' })).toEqual({
      VITE_B: 'file',
    })
    const r = vite(root, ['--mode', 'e2e', '--outDir', 'out'], {
      VITE_DATA_SOURCE: 'chosen-by-the-process',
    })
    expect(r.status, r.output).toBe(0)
    expect(found(join(root, 'out'), ['chosen-by-the-process'])).toHaveLength(1)
  })
})

describe('test fixtures (L-7)', () => {
  it('are made where git, and so the tree and prettier, ignore them', () => {
    const root = fixture({ '.env.local': 'VITE_X=dummy\n' })
    expect(root.replaceAll('\\', '/')).toContain('/node_modules/')
    const r = spawnSync(
      'git',
      ['check-ignore', '--quiet', join(root, '.env.local')],
      { cwd: appDir, env: cleanEnv() },
    )
    expect(r.status).toBe(0)
  })
})
