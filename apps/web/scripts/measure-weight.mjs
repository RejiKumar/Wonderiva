#!/usr/bin/env node
/**
 * D11 / task 7.6 weight budget gate. Reads the declared budget from
 * `<repo>/budget.json`, then sums the gzip size of everything fetched on first
 * load from the production build: index.html, its referenced JS/CSS assets, and
 * the latin font subsets (tamil subsets are not fetched for English UI).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const here = fileURLToPath(new URL('.', import.meta.url))
const appRoot = resolve(here, '..')
const repoRoot = resolve(appRoot, '..', '..')
// --dist=<directory> lets the release build weigh its own output; the default is the production build.
const distArg = process.argv.find((a) => a.startsWith('--dist='))?.slice(7)
const dist = distArg ? resolve(distArg) : join(appRoot, 'dist')

// OPS-8: this gate measures a build, so it needs one first.
if (!existsSync(join(dist, 'index.html'))) {
  console.error(
    `No build to measure: ${join(dist, 'index.html')} does not exist.\n` +
      'Build first: "npm run build -w apps/web", or "npm run build:release" which builds and then measures.',
  )
  process.exit(2)
}

const budget = JSON.parse(
  readFileSync(join(repoRoot, 'budget.json'), 'utf8'),
).firstLoadGzipBytes

const rows = []
function add(label, file) {
  if (!existsSync(file)) return
  rows.push({ label, gzip: gzipSync(readFileSync(file)).length })
}

const html = readFileSync(join(dist, 'index.html'), 'utf8')
add('index.html', join(dist, 'index.html'))
for (const match of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
  const file = join(dist, match[1].replace(/^\//, ''))
  // A partial build would otherwise weigh less than it should, and pass.
  if (!existsSync(file)) {
    console.error(
      `Incomplete build: index.html refers to ${match[1]}, which does not exist. Build again.`,
    )
    process.exit(2)
  }
  add(match[1], file)
}

const fontsDir = join(dist, 'fonts')
if (existsSync(fontsDir)) {
  for (const name of readdirSync(fontsDir)) {
    if (name.endsWith('.woff2') && !name.includes('tamil'))
      add(`fonts/${name}`, join(fontsDir, name))
  }
}

const total = rows.reduce((sum, row) => sum + row.gzip, 0)
for (const row of rows)
  console.log(`  ${String(row.gzip).padStart(8)}  ${row.label}`)
console.log(`\n  first load: ${total} B / budget ${budget} B`)

if (total > budget) {
  console.error(`Weight budget exceeded by ${total - budget} B`)
  process.exit(1)
}
console.log('Weight budget OK.')
