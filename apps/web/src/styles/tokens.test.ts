import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const appRoot = process.cwd()
const tokensPath = join(appRoot, 'src', 'styles', 'tokens.css')
const tokensCss = readFileSync(tokensPath, 'utf8')

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const sourceFiles = walk(join(appRoot, 'src')).filter(
  (f) => extname(f) === '.ts' || extname(f) === '.tsx' || extname(f) === '.css',
)

const tokenAllowed = (f: string) =>
  relative(appRoot, f).replace(/\\/g, '/') === 'src/styles/tokens.css'

const isTestFile = (f: string) => /\.test\.tsx?$/.test(f)

describe('design tokens (D1)', () => {
  it('contains the approved palette with exact values', () => {
    const palette: Record<string, string> = {
      '--color-sky': '#cfe8e4',
      '--color-neem': '#4f8f3a',
      '--color-soil': '#4a3224',
      '--color-turmeric': '#f2b632',
      '--color-hibiscus': '#d94f7a',
      '--color-slate': '#2b3a47',
    }
    for (const [name, value] of Object.entries(palette)) {
      const match = tokensCss.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))
      expect(match?.[1]?.toLowerCase(), name).toBe(value)
    }
  })

  it('defines at most two shadow tokens', () => {
    const shadows = tokensCss.match(/--shadow-\d+:/g) ?? []
    expect(shadows.length).toBeLessThanOrEqual(2)
    for (const f of sourceFiles.filter(
      (f) => extname(f) === '.css' && !tokenAllowed(f),
    )) {
      const css = readFileSync(f, 'utf8')
      expect(
        css.match(/--shadow-\d+:/g) ?? [],
        relative(appRoot, f),
      ).toHaveLength(0)
    }
  })

  it('ships the global reduced-motion block', () => {
    expect(tokensCss).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
    expect(tokensCss).toMatch(/animation-iteration-count:\s*1\s*!important/)
  })

  it('declares scene lighting vars for every data-time bucket', () => {
    for (const bucket of ['morning', 'day', 'evening', 'night']) {
      expect(tokensCss, bucket).toContain(`[data-time='${bucket}']`)
    }
    for (const name of ['--scene-sky', '--scene-light', '--scene-ground']) {
      expect(tokensCss, name).toContain(`${name}:`)
    }
  })

  it('has no colour literal anywhere in src/ outside tokens.css', () => {
    const hexOrRgb = /#[0-9a-fA-F]{3,8}\b|\brgba?\(/g
    const offenders: string[] = []
    for (const f of sourceFiles) {
      if (tokenAllowed(f) || isTestFile(f)) continue
      const matches = readFileSync(f, 'utf8').match(hexOrRgb)
      if (matches)
        offenders.push(`${relative(appRoot, f)}: ${matches.join(', ')}`)
    }
    expect(offenders).toEqual([])
  })

  it('has no raw pixel size anywhere in src/ outside tokens.css', () => {
    const rawPx = /\b\d+px\b/g
    const offenders: string[] = []
    for (const f of sourceFiles) {
      if (tokenAllowed(f) || isTestFile(f)) continue
      const matches = readFileSync(f, 'utf8').match(rawPx)
      if (matches)
        offenders.push(`${relative(appRoot, f)}: ${matches.join(', ')}`)
    }
    expect(offenders).toEqual([])
  })
})
