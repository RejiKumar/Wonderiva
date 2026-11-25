import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const script = join(process.cwd(), 'scripts', 'check-tokens.mjs')

function run(root: string): number {
  try {
    execFileSync(process.execPath, [script, '--root', root], {
      stdio: 'pipe',
    })
    return 0
  } catch (error) {
    return (error as { status?: number }).status ?? 1
  }
}

function fixtureRoot(componentSource: string): string {
  const root = mkdtempSync(join(tmpdir(), 'token-gate-'))
  mkdirSync(join(root, 'components'))
  mkdirSync(join(root, 'routes'))
  writeFileSync(join(root, 'components', 'Sample.tsx'), componentSource)
  return root
}

describe('token gate script', () => {
  it('exits 0 on the real source tree', () => {
    expect(run(join(process.cwd(), 'src'))).toBe(0)
  })

  it('exits 0 for token-based source', () => {
    const root = fixtureRoot(
      'export const C = () => <p style={{ color: "var(--color-text)" }}>x</p>\n',
    )
    expect(run(root)).toBe(0)
  })

  it('fails on a hex colour', () => {
    const root = fixtureRoot(
      'export const C = () => <p style={{ color: "#ff0000" }}>x</p>\n',
    )
    expect(run(root)).not.toBe(0)
  })

  it('fails on a raw px value', () => {
    const root = fixtureRoot(
      'export const C = () => <p style={{ width: "12px" }}>x</p>\n',
    )
    expect(run(root)).not.toBe(0)
  })

  it('ignores test files', () => {
    const root = mkdtempSync(join(tmpdir(), 'token-gate-'))
    mkdirSync(join(root, 'components'))
    mkdirSync(join(root, 'routes'))
    writeFileSync(
      join(root, 'components', 'Sample.test.tsx'),
      'const color = "#ff0000"\n',
    )
    expect(run(root)).toBe(0)
  })
})
