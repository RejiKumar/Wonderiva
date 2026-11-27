import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { LANGUAGES } from './i18n/languages'
import { PASSWORD_MIN_LENGTH } from './lib/types'

// ACC-1/3/7: the declared Supabase Auth settings must match what the app and the requirements say.
// This checks the repository's INTENDED configuration only, not any hosted project.
const root = resolve(__dirname, '../../..')
const read = (path: string) => readFileSync(resolve(root, path), 'utf8')
const parsed = ts.parseConfigFileTextToJson(
  'config.jsonc',
  read('supabase/config.jsonc'),
)
const config = parsed.config as {
  remotes: Record<string, { auth?: unknown }>
  auth: {
    minimum_password_length: number
    email: { enable_confirmations: boolean; require_current_password?: boolean }
  }
}

describe('intended Supabase auth configuration', () => {
  it('parses', () => expect(parsed.error).toBeUndefined())
  it('uses the same eight-character minimum everywhere', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8)
    expect(config.auth.minimum_password_length).toBe(PASSWORD_MIN_LENGTH)
    expect(read('specs/01-requirements/requirements.md')).toContain(
      `at least ${PASSWORD_MIN_LENGTH} characters`,
    )
    for (const { code } of LANGUAGES) {
      const { auth } = JSON.parse(
        read(`apps/web/src/i18n/locales/${code}/common.json`),
      ) as { auth: { passwordRule: string; err: { passwordShort: string } } }
      for (const text of [auth.passwordRule, auth.err.passwordShort])
        expect(text, code).toMatch(/[8٨８]/)
    }
  })
  it('keeps email confirmation on', () => {
    expect(config.auth.email.enable_confirmations).toBe(true)
  })
  it('has the server require the current password for ordinary changes', () => {
    expect(config.auth.email.require_current_password).toBe(true)
  })
  it('does not let a remote block override these settings', () => {
    for (const remote of Object.values(config.remotes))
      expect(remote.auth).toBeUndefined()
  })
})
