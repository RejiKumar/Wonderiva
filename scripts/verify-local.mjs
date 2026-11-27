#!/usr/bin/env node
/**
 * Full local verification with REAL exit codes and per-step logs (no launcher-shell guessing).
 *   node scripts/verify-local.mjs            # everything
 *   node scripts/verify-local.mjs --fast     # skip Firefox/WebKit
 * Writes verification-logs/<step>.log and verification-logs/summary.json (git-ignored).
 * Never touches git or any remote service.
 */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, openSync, closeSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const logs = join(root, 'verification-logs')
mkdirSync(logs, { recursive: true })
const fast = process.argv.includes('--fast')
// --only=firefox,webkit runs just those steps (e.g. to re-run a failed browser).
const only = process.argv
  .find((a) => a.startsWith('--only='))
  ?.slice(7)
  .split(',')

// A stale preview server on :4173 serves an old bundle and makes e2e fail misleadingly: clear it first.
if (process.platform === 'win32') {
  const r = spawnSync('netstat', ['-ano'], { encoding: 'utf8' })
  for (const line of r.stdout.split('\n'))
    if (/:4173\s.*LISTENING/.test(line)) {
      const pid = line.trim().split(/\s+/).pop()
      if (pid && /^\d+$/.test(pid))
        spawnSync('taskkill', ['/F', '/PID', pid], { stdio: 'ignore' })
    }
}

const e2e = (project, extra = '') =>
  `npx playwright test --project=${project} --reporter=line ${extra}`
const steps = [
  ['check', 'npm run check', root],
  ['build', 'npm run build -w apps/web', root],
  ['weight', 'npm run weight -w apps/web', root],
  ['chromium', e2e('chromium'), join(root, 'apps/web')],
  ...(fast
    ? []
    : [
        ['firefox', e2e('firefox', '--workers=1'), join(root, 'apps/web')],
        ['webkit', e2e('webkit', '--workers=1'), join(root, 'apps/web')],
      ]),
]

const summary = []
for (const [name, cmd, cwd] of steps) {
  if (only && !only.includes(name)) continue
  const started = Date.now()
  const fd = openSync(join(logs, `${name}.log`), 'w')
  const r = spawnSync(cmd, {
    cwd,
    shell: true,
    stdio: ['ignore', fd, fd],
    timeout: 25 * 60 * 1000,
  })
  closeSync(fd)
  const entry = {
    step: name,
    command: cmd,
    exitCode: r.status,
    signal: r.signal,
    timedOut: r.error?.code === 'ETIMEDOUT',
    seconds: Math.round((Date.now() - started) / 1000),
  }
  summary.push(entry)
  console.log(
    `${entry.exitCode === 0 ? 'PASS' : 'FAIL'} ${name} (exit ${entry.exitCode}, ${entry.seconds}s)`,
  )
}
writeFileSync(join(logs, only ? `summary-${only.join('-')}.json` : 'summary.json'), JSON.stringify(summary, null, 2))
process.exit(summary.every((s) => s.exitCode === 0) ? 0 : 1)
