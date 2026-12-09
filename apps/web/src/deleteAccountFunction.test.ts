import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import {
  handle,
  type ClientLike,
  type Dependencies,
} from '../../../supabase/functions/delete-account/handler'

// ACC-5, OPS-7: the delete-account function deletes only the caller's own account, and says nothing about why
// it failed. Run against the handler with stand-in clients; nothing here runs under Deno or reaches a project.
const URL = 'https://abcdefghijklmnopqrst.supabase.co'
const ANON = 'anon-key-invented'
const SERVICE = 'service-key-invented-secret'
const TOKEN = 'Bearer token-of-parent-1'

function setup(
  opts: {
    env?: Record<string, string | undefined>
    user?: { id: string } | null
    getUserError?: unknown
    deleteError?: { message: string } | null
    throwOnDelete?: boolean
  } = {},
) {
  const deleted: string[] = []
  const created: Array<{ url: string; key: string; options: unknown }> = []
  const logs: string[] = []
  const env: Record<string, string | undefined> = {
    SUPABASE_URL: URL,
    SUPABASE_ANON_KEY: ANON,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    ...opts.env,
  }
  const deps: Dependencies = {
    env: (name) => env[name],
    log: (message) => logs.push(message),
    createClient(url, key, options) {
      created.push({ url, key, options })
      const client: ClientLike = {
        auth: {
          getUser: async () => ({
            data: {
              user: opts.user === undefined ? { id: 'parent-1' } : opts.user,
            },
            error: opts.getUserError ?? null,
          }),
          admin: {
            deleteUser: async (id) => {
              if (opts.throwOnDelete) throw new Error('socket closed')
              if (opts.deleteError) return { error: opts.deleteError }
              deleted.push(id)
              return { error: null }
            },
          },
        },
      }
      return client
    },
  }
  return { deps, deleted, created, logs }
}
const post = (headers: Record<string, string> = { Authorization: TOKEN }) =>
  new Request('https://f.example/delete-account', {
    method: 'POST',
    headers,
  })
const body = async (r: Response) => JSON.parse(await r.text())

describe('who may call it', () => {
  it('answers the browser preflight without a token', async () => {
    const t = setup()
    const r = await handle(
      new Request('https://f.example/', { method: 'OPTIONS' }),
      t.deps,
    )
    expect(r.status).toBe(200)
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(r.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS')
    expect(t.created).toEqual([])
  })

  it.each(['GET', 'PUT', 'PATCH', 'DELETE'])(
    'a %s with a valid token deletes nothing',
    async (method) => {
      const t = setup()
      const r = await handle(
        new Request('https://f.example/', {
          method,
          headers: { Authorization: TOKEN },
        }),
        t.deps,
      )
      expect(r.status).toBe(405)
      expect(r.headers.get('Allow')).toBe('POST, OPTIONS')
      expect(t.created).toEqual([])
      expect(t.deleted).toEqual([])
    },
  )

  it.each([
    ['no Authorization header', {}],
    ['an empty one', { Authorization: '' }],
    ['a Basic credential', { Authorization: 'Basic dXNlcjpwdw==' }],
    ['a Bearer with no token', { Authorization: 'Bearer' }],
    ['a Bearer with only spaces', { Authorization: 'Bearer   ' }],
  ])('refuses %s before any client is made', async (_, headers) => {
    const t = setup()
    const r = await handle(post(headers), t.deps)
    expect(r.status).toBe(401)
    expect(t.created).toEqual([])
    expect(t.deleted).toEqual([])
  })

  it('refuses a token the platform does not accept, and deletes nothing', async () => {
    for (const opts of [
      { getUserError: { message: 'invalid JWT' } },
      { user: null },
    ]) {
      const t = setup(opts)
      const r = await handle(post(), t.deps)
      expect(r.status).toBe(401)
      expect(await body(r)).toEqual({ error: 'Unauthorized' })
      expect(t.deleted).toEqual([])
      // the service-role client is never made for an unauthenticated caller
      expect(t.created.map((c) => c.key)).toEqual([ANON])
    }
  })
})

describe('what it deletes', () => {
  it("deletes the account of the token's user, once, and nothing else", async () => {
    const t = setup({ user: { id: 'parent-1' } })
    const request = new Request('https://f.example/delete-account?id=victim', {
      method: 'POST',
      headers: { Authorization: TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'victim', user_id: 'victim' }),
    })
    const r = await handle(request, t.deps)
    expect(r.status).toBe(200)
    expect(await body(r)).toEqual({ ok: true })
    expect(t.deleted).toEqual(['parent-1'])
  })

  it('checks the token with the caller’s own credentials and deletes with the service role', async () => {
    const t = setup()
    await handle(post(), t.deps)
    expect(t.created).toEqual([
      {
        url: URL,
        key: ANON,
        options: { global: { headers: { Authorization: TOKEN } } },
      },
      { url: URL, key: SERVICE, options: { auth: { persistSession: false } } },
    ])
  })

  it('never sends a key back', async () => {
    const t = setup()
    const r = await handle(post(), t.deps)
    const text = await r.clone().text()
    expect(text).not.toContain(SERVICE)
    expect(text).not.toContain(ANON)
    expect(JSON.stringify([...r.headers])).not.toContain(SERVICE)
  })
})

describe('when something is wrong', () => {
  it.each(['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'])(
    'without %s it deletes nothing and does not say which is missing',
    async (name) => {
      const t = setup({ env: { [name]: undefined } })
      const r = await handle(post(), t.deps)
      expect(r.status).toBe(500)
      expect(await body(r)).toEqual({ error: 'Server is not configured' })
      expect(t.deleted).toEqual([])
      expect(t.logs).toHaveLength(1)
      expect(t.logs[0]).not.toContain(name)
    },
  )

  it('tells the caller a fixed sentence when the deletion fails, and keeps the detail in the log', async () => {
    const detail = 'update or delete on table "users" violates foreign key'
    const t = setup({ deleteError: { message: detail } })
    const r = await handle(post(), t.deps)
    expect(r.status).toBe(500)
    const text = await r.text()
    expect(JSON.parse(text)).toEqual({ error: 'Could not delete the account' })
    expect(text).not.toContain('foreign key')
    expect(t.logs.join('\n')).toContain(detail)
    expect(t.deleted).toEqual([])
  })

  it('treats an unexpected exception the same way, without leaking it', async () => {
    const t = setup({ throwOnDelete: true })
    const r = await handle(post(), t.deps)
    expect(r.status).toBe(500)
    const text = await r.text()
    expect(JSON.parse(text)).toEqual({ error: 'Could not delete the account' })
    expect(text).not.toContain('socket')
    expect(t.logs.join('\n')).toContain('socket closed')
  })

  it('a second request after a success asks again and is simply refused by the platform', async () => {
    // The token of a deleted user no longer validates (getUser fails): nothing is deleted twice.
    const t = setup({ user: null })
    const r = await handle(post(), t.deps)
    expect(r.status).toBe(401)
    expect(t.deleted).toEqual([])
  })
})

describe('what the repository pins', () => {
  const root = resolve(__dirname, '../../..')
  const read = (path: string) => readFileSync(resolve(root, path), 'utf8')
  const entry = read('supabase/functions/delete-account/index.ts')
  const handlerSource = read('supabase/functions/delete-account/handler.ts')

  it('imports the client library at an exact version equal to the one the app uses', () => {
    const imports = [...entry.matchAll(/from '([^']+)'/g)].map((m) => m[1]!)
    const library = imports.find((i) => i.includes('supabase-js'))!
    expect(library).toMatch(/^npm:@supabase\/supabase-js@\d+\.\d+\.\d+$/)
    const installed = JSON.parse(
      read('node_modules/@supabase/supabase-js/package.json'),
    ) as { version: string }
    expect(library.endsWith(`@${installed.version}`)).toBe(true)
    for (const i of imports)
      expect(i, 'only the library and the handler').toMatch(
        /^(npm:@supabase\/supabase-js@\d+\.\d+\.\d+|\.\/handler\.ts)$/,
      )
  })

  it('has no floating major-version import and no key in the source', () => {
    for (const source of [entry, handlerSource]) {
      expect(source).not.toMatch(/supabase-js@\d+["'`]/)
      expect(source).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|sb_secret_/)
    }
    expect(handlerSource).not.toMatch(/^\s*import\s/m)
  })

  it('the configuration declares that the platform checks the token', () => {
    const parsed = ts.parseConfigFileTextToJson(
      'config.jsonc',
      read('supabase/config.jsonc'),
    )
    expect(parsed.error).toBeUndefined()
    const config = parsed.config as {
      functions?: Record<string, { verify_jwt?: boolean }>
    }
    expect(config.functions?.['delete-account']?.verify_jwt).toBe(true)
  })

  it('the app calls it with POST (supabase-js invoke), so refusing other methods breaks nothing', () => {
    const auth = read('apps/web/src/lib/auth.ts')
    expect(auth).toContain("functions.invoke('delete-account')")
    expect(auth).not.toMatch(/invoke\('delete-account',\s*\{[^}]*method/)
  })
})
