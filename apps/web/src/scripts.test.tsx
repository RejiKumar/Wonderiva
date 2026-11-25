import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import './i18n'
import App from './App'
import { AuthProvider } from './auth/AuthContext'
import { asClient, fakeClient } from './test/fakes'

const appRoot = process.cwd()

function scriptSrcs(html: string): string[] {
  return [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]!)
}

function isFirstParty(src: string): boolean {
  if (src.startsWith('/')) return true
  if (!/^[a-z]+:/i.test(src)) return true // relative
  try {
    const url = new URL(src)
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

describe('no third-party scripts', () => {
  it('index.html loads only first-party scripts', () => {
    const html = readFileSync(join(appRoot, 'index.html'), 'utf8')
    const srcs = scriptSrcs(html)
    expect(srcs.length).toBeGreaterThan(0)
    for (const src of srcs) expect(isFirstParty(src), src).toBe(true)
  })

  it('rendered app adds no external scripts', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider client={asClient(fakeClient())}>
          <App />
        </AuthProvider>
      </MemoryRouter>,
    )
    const srcs = [...container.querySelectorAll('script[src]')].map((s) =>
      s.getAttribute('src')!,
    )
    for (const src of srcs) expect(isFirstParty(src), src).toBe(true)
  })

  it('built dist/index.html loads only first-party scripts', () => {
    const distHtml = join(appRoot, 'dist', 'index.html')
    if (!existsSync(distHtml)) return // build not run yet; covered in CI/e2e
    const srcs = scriptSrcs(readFileSync(distHtml, 'utf8'))
    expect(srcs.length).toBeGreaterThan(0)
    for (const src of srcs) expect(isFirstParty(src), src).toBe(true)
  })
})
