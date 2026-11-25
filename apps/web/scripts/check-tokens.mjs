#!/usr/bin/env node
/**
 * D12.2 token gate: no hex colours and no raw `Npx` values in component or
 * route source. The only legal homes for literals are tokens.css (colours) and
 * ui.config.ts (hit sizes), which this scan never reads.
 *
 * Usage: node scripts/check-tokens.mjs [--root <dir>]
 *   --root overrides the app `src` directory (used by the fixture test).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const appRoot = resolve(here, '..')

const args = process.argv.slice(2)
const rootFlag = args.indexOf('--root')
const scanRoot =
  rootFlag >= 0 ? resolve(args[rootFlag + 1]) : join(appRoot, 'src')

const EXT = /\.(ts|tsx|css)$/
const SKIP = /\.test\.(ts|tsx)$/
const HEX = /#[0-9a-fA-F]{3,8}\b/
const PX = /\b\d+px\b/

function filesIn(dir) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries.flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return filesIn(full)
    if (!EXT.test(entry.name) || SKIP.test(entry.name)) return []
    return [full]
  })
}

const violations = []
for (const area of ['components', 'routes']) {
  for (const file of filesIn(join(scanRoot, area))) {
    const lines = readFileSync(file, 'utf8').split(/\r?\n/)
    lines.forEach((line, index) => {
      for (const [label, pattern] of [
        ['hex colour', HEX],
        ['raw px', PX],
      ]) {
        const match = line.match(pattern)
        if (match) {
          violations.push(
            `${relative(appRoot, file)}:${index + 1}  ${label} "${match[0]}"`,
          )
        }
      }
    })
  }
}

if (violations.length > 0) {
  console.error('Token gate failed: use tokens.css / ui.config.ts instead.\n')
  for (const violation of violations) console.error('  ' + violation)
  process.exit(1)
}

console.log(
  'Token gate passed (no hex colours or raw px in components/routes).',
)
