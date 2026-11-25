import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// SEC-5: the deployed header policy must stay strict and compatible with what the app loads.
const text = readFileSync(join(__dirname, '..', 'public', '_headers'), 'utf8')
const csp = /Content-Security-Policy:\s*(.+)/.exec(text)?.[1] ?? ''
const directive = (name: string) =>
  csp
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `))

describe('security headers (SEC-5)', () => {
  it('has a CSP with a locked-down default', () => {
    expect(directive('default-src')).toBe("default-src 'self'")
    expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'")
    expect(directive('object-src')).toBe("object-src 'none'")
    expect(directive('base-uri')).toBe("base-uri 'self'")
  })
  it('never allows eval or inline/remote scripts', () => {
    const script = directive('script-src') ?? ''
    expect(script).toBe("script-src 'self'")
  })
  it('does not allow arbitrary https image or media hosts (no tracking pixels)', () => {
    for (const d of ['img-src', 'media-src', 'connect-src'])
      expect(directive(d)).not.toMatch(/(^|\s)https:(\s|$)/)
  })
  it('only talks to self and Supabase', () => {
    const connect = directive('connect-src') ?? ''
    expect(connect.replace('connect-src', '').trim().split(/\s+/).sort()).toEqual(
      ["'self'", 'https://*.supabase.co', 'wss://*.supabase.co'].sort(),
    )
  })
  it('sets the baseline hardening headers', () => {
    for (const h of [
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy:',
      'X-Frame-Options: DENY',
      'Strict-Transport-Security:',
      'Permissions-Policy:',
      'Cross-Origin-Opener-Policy: same-origin',
    ])
      expect(text).toContain(h)
  })
})
