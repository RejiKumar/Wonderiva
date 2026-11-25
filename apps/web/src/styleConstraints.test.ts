import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = join(process.cwd(), 'src')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return /\.(ts|tsx|css)$/.test(entry.name) ? [full] : []
  })
}

function read(file: string): string {
  return readFileSync(file, 'utf8')
}

const allSource = sourceFiles(src)
  .map((file) => ({ file, text: read(file) }))
  .filter(
    ({ file }) => !file.endsWith('.test.ts') && !file.endsWith('.test.tsx'),
  )

// WONDERIVA's magical theme (decision D-007) is exempt from the legacy Mannvaasam gradient ban.
const isWonderivaTheme = (file: string) => /wonderiva\.css$/.test(file)

describe('style constraints (design D1 elevation + brief bans)', () => {
  it('uses no background gradients', () => {
    const offenders = allSource
      .filter(({ file }) => !isWonderivaTheme(file))
      .filter(({ text }) => /gradient/i.test(text))
      .map(({ file }) => file)
    expect(offenders).toEqual([])
  })

  it('uses no all-caps eyebrow labels', () => {
    const offenders = allSource
      .filter(({ text }) => /\buppercase\b/i.test(text))
      .map(({ file }) => file)
    expect(offenders).toEqual([])
  })

  it('defines exactly two elevation tokens', () => {
    const tokens = read(join(src, 'styles', 'tokens.css'))
    const shadows = tokens.match(/--shadow-\d+:/g) ?? []
    expect(new Set(shadows).size).toBe(2)
  })

  it('uses organic radius for child profile tags (not generic rounded cards)', () => {
    const home = read(join(src, 'routes', 'ChildHome.tsx'))
    expect(home).toContain('--radius-organic')
  })
})
