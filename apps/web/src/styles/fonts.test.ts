import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const appRoot = process.cwd()
const repoRoot = join(appRoot, '..', '..')
const fontsCss = readFileSync(
  join(appRoot, 'src', 'styles', 'fonts.css'),
  'utf8',
)
const licenses = readFileSync(join(repoRoot, 'content', 'licenses.md'), 'utf8')
const fontDir = join(appRoot, 'public', 'fonts')

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

describe('self-hosted fonts (D2)', () => {
  it('fonts.css references only local files that exist', () => {
    const urls = [...fontsCss.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]!)
    expect(urls.length).toBeGreaterThanOrEqual(6)
    for (const url of urls) {
      expect(url.startsWith('/fonts/'), url).toBe(true)
      expect(existsSync(join(appRoot, 'public', url.slice(1))), url).toBe(true)
    }
  })

  it('declares both families with font-display swap and Tamil unicode ranges', () => {
    expect(fontsCss).toContain("font-family: 'Baloo Thambi 2'")
    expect(fontsCss).toContain("font-family: 'Hind Madurai'")
    const faces = fontsCss.split('@font-face').slice(1)
    expect(faces.length).toBe(6)
    for (const face of faces) {
      expect(face).toContain('font-display: swap')
      expect(face).toContain('unicode-range:')
    }
    const tamilFaces = faces.filter((f) => f.includes('U+0B82-0BFA'))
    expect(tamilFaces).toHaveLength(3)
  })

  it('no font CDN is referenced anywhere in app source', () => {
    const cdnPattern =
      /fonts\.googleapis|fonts\.gstatic|typekit|fontawesome|use\.fonts/i
    const files = [
      ...walk(join(appRoot, 'src')).filter((f) => !/\.test\.tsx?$/.test(f)),
      join(appRoot, 'index.html'),
      join(appRoot, 'vite.config.ts'),
    ]
    const offenders = files.filter((f) =>
      cdnPattern.test(readFileSync(f, 'utf8')),
    )
    expect(offenders.map((f) => relative(appRoot, f))).toEqual([])
  })

  it('every shipped woff2 is declared in fonts.css and recorded in licenses.md', () => {
    const files = readdirSync(fontDir).filter((f) => extname(f) === '.woff2')
    expect(files.length).toBe(6)
    for (const name of files) {
      expect(fontsCss, name).toContain(`/fonts/${name}`)
      expect(licenses, name).toContain(name)
    }
  })
})
