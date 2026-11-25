#!/usr/bin/env node
/**
 * Generates native-speaker review sheets (I18N-6, R-04): one CSV per non-English language covering
 * UI strings and sample catalogue content. Every row starts as `machine-draft`; the reviewer columns
 * are left BLANK. This script never marks anything approved. Output: content/translation-review/
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { items } from '../supabase/seed/catalogue.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'content', 'translation-review')
mkdirSync(out, { recursive: true })
const langs = ['ta', 'ml', 'hi', 'ar', 'es', 'fr', 'ja', 'zh']
const load = (l) =>
  JSON.parse(
    readFileSync(
      join(root, 'apps/web/src/i18n/locales', l, 'common.json'),
      'utf8',
    ),
  )
const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null
      ? flat(v, p ? `${p}.${k}` : k)
      : [[p ? `${p}.${k}` : k, String(v)]],
  )
const csv = (cells) =>
  cells.map((c) => `"${String(c ?? '').replaceAll('"', '""')}"`).join(',')
const HEAD = [
  'scope',
  'key',
  'english',
  'translation',
  'status',
  'reviewer_name',
  'reviewer_decision',
  'reviewer_corrected_text',
  'reviewed_on',
]

const en = Object.fromEntries(flat(load('en')))
let total = 0
for (const l of langs) {
  const rows = [csv(HEAD)]
  const tr = Object.fromEntries(flat(load(l)))
  for (const [k, e] of Object.entries(en)) {
    if (k in tr)
      rows.push(csv(['ui', k, e, tr[k], 'machine-draft', '', '', '', '']))
    else rows.push(csv(['ui', k, e, '', 'MISSING (falls back to English)']))
  }
  for (const it of items) {
    const src = it.tr.en
    const t = it.tr[l]
    if (!t) continue
    rows.push(csv(['content', `${it.slug}#title`, src.t, t.t, 'machine-draft']))
    rows.push(
      csv(['content', `${it.slug}#description`, src.d, t.d, 'machine-draft']),
    )
    for (const field of ['pages', 'lyrics', 'steps', 'instructions', 'facts']) {
      ;(t[field] ?? []).forEach((line, i) =>
        rows.push(
          csv([
            'content',
            `${it.slug}#${field}[${i}]`,
            src[field]?.[i] ?? '',
            line,
            'machine-draft',
          ]),
        ),
      )
    }
  }
  writeFileSync(join(out, `${l}.csv`), rows.join('\n') + '\n', 'utf8')
  total += rows.length - 1
  console.log(`${l}: ${rows.length - 1} rows`)
}
console.log(`total ${total} rows -> ${out}`)
