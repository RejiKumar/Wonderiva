import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  deleteAccount,
  signIn,
  signOut,
  requestPasswordReset,
  signUp,
  updateLanguage,
  readLanguage,
  chosenLanguage,
  changePassword,
  completePasswordRecovery,
  GENERIC_AUTH_ERROR,
  DUPLICATE_EMAIL_ERROR,
} from './auth'
import { fakeClient as accountClient, type ParentsWrite } from '../test/fakes'

function fakeClient() {
  return {
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getUser: vi.fn(),
      getSession: vi.fn(),
      resetPasswordForEmail: vi.fn(),
      updateUser: vi.fn(),
    },
    from: vi.fn(),
    functions: { invoke: vi.fn() },
  }
}

function client(c: ReturnType<typeof fakeClient>): SupabaseClient {
  return c as unknown as SupabaseClient
}

describe('signIn', () => {
  it('returns generic error for wrong password', async () => {
    const c = fakeClient()
    c.auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    })
    const result = await signIn(client(c), {
      email: 'a@b.co',
      password: 'wrong-password',
    })
    expect(result.ok).toBe(false)
    expect(result.message).toBe(GENERIC_AUTH_ERROR)
  })

  it('returns identical error for unknown email', async () => {
    const c = fakeClient()
    c.auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: 'User not found' },
    })
    const result = await signIn(client(c), {
      email: 'nobody@b.co',
      password: 'whatever1234',
    })
    expect(result.ok).toBe(false)
    expect(result.message).toBe(GENERIC_AUTH_ERROR)
  })

  it('rejects invalid input before calling the network', async () => {
    const c = fakeClient()
    const result = await signIn(client(c), {
      email: 'not-an-email',
      password: 'x',
    })
    expect(result.ok).toBe(false)
    expect(c.auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('succeeds with the user id', async () => {
    const c = fakeClient()
    c.auth.signInWithPassword.mockResolvedValue({
      data: { user: { id: 'u1' } },
      error: null,
    })
    const result = await signIn(client(c), {
      email: 'parent@b.co',
      password: 'correct-horse-1',
    })
    expect(result).toEqual({ ok: true, userId: 'u1' })
  })
})

describe('signUp', () => {
  it('rejects weak passwords before calling the network', async () => {
    const c = fakeClient()
    const result = await signUp(client(c), {
      email: 'a@b.co',
      password: 'short',
    })
    expect(result.ok).toBe(false)
    expect(c.auth.signUp).not.toHaveBeenCalled()
  })

  it('maps duplicate email to a specific message', async () => {
    const c = fakeClient()
    c.auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'User already registered' },
    })
    const result = await signUp(client(c), {
      email: 'a@b.co',
      password: 'correct-horse-1',
    })
    expect(result.ok).toBe(false)
    expect(result.message).toBe(DUPLICATE_EMAIL_ERROR)
  })

  it('returns the user id when a session is granted', async () => {
    const c = fakeClient()
    c.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u1' }, session: { access_token: 't' } },
      error: null,
    })
    const result = await signUp(client(c), {
      email: ' parent@b.co ',
      password: 'correct-horse-1',
    })
    expect(result.ok).toBe(true)
    expect(result.userId).toBe('u1')
    expect(c.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'parent@b.co',
        password: 'correct-horse-1',
      }),
    )
  })

  it('signals email confirmation when no session is returned', async () => {
    const c = fakeClient()
    c.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u1' }, session: null },
      error: null,
    })
    const result = await signUp(client(c), {
      email: 'parent@b.co',
      password: 'correct-horse-1',
    })
    expect(result.ok).toBe(true)
    expect(result.message).toBe('CHECK_EMAIL_CONFIRMATION')
  })
})

describe('updateLanguage (ACC-4)', () => {
  const STAMP = '2026-11-27T10:00:00.000001+00:00'
  const saving = (answer: { data: unknown; error: unknown }) => {
    const c = fakeClient()
    c.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    const select = vi.fn().mockResolvedValue(answer)
    const versionIs = vi.fn().mockReturnValue({ select })
    const versionEq = vi.fn().mockReturnValue({ select })
    const eq = vi.fn().mockReturnValue({ eq: versionEq, is: versionIs })
    const update = vi.fn().mockReturnValue({ eq })
    const looked = vi.fn().mockResolvedValue({
      data: [{ id: 'u1', language_selected_at: STAMP }],
      error: null,
    })
    const look = vi.fn().mockReturnValue({ eq: looked })
    c.from.mockReturnValue({ update, select: look })
    return { c, update, eq, select, versionEq, look, looked }
  }

  it('succeeds only when the saved row comes back', async () => {
    const { c, update, eq, select, versionEq, look, looked } = saving({
      data: [{ id: 'u1', language: 'ta' }],
      error: null,
    })
    expect(await updateLanguage(client(c), 'ta')).toEqual({ ok: true })
    expect(update).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith({ language: 'ta' })
    expect(eq).toHaveBeenCalledWith('id', 'u1')
    expect(select).toHaveBeenCalledWith('id, language')
    // the write names the version it replaces, exactly as the database worded it
    expect(look).toHaveBeenCalledWith('id, language_selected_at')
    expect(looked).toHaveBeenCalledWith('id', 'u1')
    expect(versionEq).toHaveBeenCalledWith('language_selected_at', STAMP)
  })

  it.each([
    ['no row matched', { data: [], error: null }],
    ['nothing was returned', { data: null, error: null }],
    [
      'another value is stored',
      { data: [{ id: 'u1', language: 'en' }], error: null },
    ],
    [
      'another row came back',
      { data: [{ id: 'u2', language: 'ta' }], error: null },
    ],
    [
      'the database refused',
      { data: null, error: { message: 'permission denied for table parents' } },
    ],
  ])(
    'fails when %s, without passing database text on',
    async (_name, answer) => {
      const { c } = saving(answer)
      expect(await updateLanguage(client(c), 'ta')).toEqual({
        ok: false,
        code: 'generic',
      })
    },
  )

  it('fails when the request itself throws', async () => {
    const { c, select } = saving({ data: null, error: null })
    select.mockRejectedValue(new TypeError('Failed to fetch'))
    expect(await updateLanguage(client(c), 'ta')).toEqual({
      ok: false,
      code: 'generic',
    })
  })

  it('fails when signed out', async () => {
    const c = fakeClient()
    c.auth.getUser.mockResolvedValue({ data: { user: null } })
    const result = await updateLanguage(client(c), 'en')
    expect(result.ok).toBe(false)
    expect(c.from).not.toHaveBeenCalled()
  })

  // A choice made by one account must never be written to another that signed in meanwhile.
  it('writes nothing when the session now belongs to someone else', async () => {
    const { c, update } = saving({
      data: [{ id: 'u1', language: 'ta' }],
      error: null,
    })
    const result = await updateLanguage(client(c), 'ta', 'earlier-user')
    expect(result).toEqual({ ok: false, code: 'generic' })
    expect(update).not.toHaveBeenCalled()
    expect(await updateLanguage(client(c), 'ta', 'u1')).toEqual({ ok: true })
  })
})

// I18N-9: a write may never be answered, and the database may apply it at any later moment. Whenever it does,
// it must not replace a newer choice.
describe('updateLanguage: an older write never replaces a newer one (I18N-9)', () => {
  const session = { sessionUser: { id: 'u1' } }
  const failed = { ok: false, code: 'generic' }
  /** Holds every write on its way to the database, to be applied when the test says. */
  function onTheWay(c: ReturnType<typeof accountClient>) {
    const writes: Array<ParentsWrite & { arrive: () => void }> = []
    c.__answerParents(
      (write) =>
        new Promise((resolve) => {
          writes.push({ ...write, arrive: () => resolve(write.apply()) })
        }),
    )
    return async (index: number) => {
      await vi.waitFor(() => expect(writes.length).toBeGreaterThan(index))
      return writes[index]!
    }
  }

  const whileWanted = (wanted: () => boolean, overtaking = true) => ({
    wanted,
    overtaking,
  })

  /** Two choices, the older one's write still on its way when the newer one is made. */
  async function overtaken() {
    const c = accountClient(session)
    const write = onTheWay(c)
    let current = 'ml'
    const choose = (code: string) => {
      const second = current !== code
      current = code
      return updateLanguage(
        client(c),
        code,
        'u1',
        whileWanted(() => current === code, second),
      )
    }
    const older = choose('ml')
    await write(0)
    const newer = choose('ta')
    await write(1)
    return { c, write, older, newer }
  }

  it('names "no recorded choice" for the first one', async () => {
    const c = accountClient(session)
    const write = onTheWay(c)
    const saving = updateLanguage(client(c), 'ta')
    const first = await write(0)
    expect(first.version).toBeNull()
    first.arrive()
    expect(await saving).toEqual({ ok: true })
    expect(c.__account.language).toBe('ta')
  })

  it('refuses an older write that arrives after a newer one was stored', async () => {
    const { c, write, older, newer } = await overtaken()
    ;(await write(1)).arrive()
    expect(await newer).toEqual({ ok: true })
    ;(await write(0)).arrive() // delayed on the way, applied last
    expect(await older).toEqual(failed)
    expect(c.__account.language).toBe('ta')
    expect(c.__calls.updates).toHaveLength(2) // not tried again
  })

  it('tries again when the older write got there first, so the newer one is stored', async () => {
    const { c, write, older, newer } = await overtaken()
    ;(await write(0)).arrive()
    expect(await older).toEqual({ ok: true })
    ;(await write(1)).arrive() // names the version the older write has just replaced
    ;(await write(2)).arrive()
    expect(await newer).toEqual({ ok: true })
    expect(c.__account.language).toBe('ta')
    expect(c.__calls.updates.map((u) => u.language)).toEqual(['ml', 'ta', 'ta'])
  })

  it('does not write a choice that was replaced while its version was read', async () => {
    const c = accountClient(session)
    expect(
      await updateLanguage(
        client(c),
        'ml',
        'u1',
        whileWanted(() => false),
      ),
    ).toEqual(failed)
    expect(c.__calls.updates).toEqual([])
  })

  it('does not try again once replaced', async () => {
    const c = accountClient(session)
    const write = onTheWay(c)
    let wanted = true
    const saving = updateLanguage(
      client(c),
      'ml',
      'u1',
      whileWanted(() => wanted),
    )
    const first = await write(0)
    // someone else's write gets there first, and a newer choice is made here
    c.__account.language_selected_at = '2026-11-28T09:00:00.5+00:00'
    wanted = false
    first.arrive()
    expect(await saving).toEqual(failed)
    expect(c.__calls.updates).toHaveLength(1)
  })

  // Another device or tab: its choice is newer than one this session is still trying to store.
  it('does not replace a choice stored by someone else meanwhile', async () => {
    const c = accountClient(session)
    const write = onTheWay(c)
    const saving = updateLanguage(client(c), 'ta')
    const first = await write(0)
    c.__account.language = 'fr'
    c.__account.language_selected_at = '2026-11-28T09:00:00.5+00:00'
    first.arrive()
    expect(await saving).toEqual(failed)
    expect(c.__account.language).toBe('fr')
    expect(c.__calls.updates).toHaveLength(1)
  })

  it('reports a refusal at once when nothing else has written', async () => {
    const c = accountClient(session)
    c.__answerParents(async () => ({ data: [], error: null }))
    expect(
      await updateLanguage(
        client(c),
        'ta',
        'u1',
        whileWanted(() => true),
      ),
    ).toEqual(failed)
    expect(c.__calls.updates).toHaveLength(1)
    expect(c.__calls.versionReads).toHaveLength(2)
  })

  it('gives up when the choice keeps changing under it', async () => {
    const c = accountClient(session)
    let moves = 0
    c.__answerParents(async (write) => {
      c.__account.language_selected_at = `2026-11-28T09:00:00.${++moves}+00:00`
      return write.apply()
    })
    expect(
      await updateLanguage(
        client(c),
        'ta',
        'u1',
        whileWanted(() => true),
      ),
    ).toEqual(failed)
    expect(c.__calls.updates).toHaveLength(5)
  })

  it.each([
    ['refuses', async () => ({ data: null, error: { message: 'denied' } })],
    ['finds no row', async () => ({ data: [], error: null })],
    [
      'returns another row',
      async () => ({
        data: [{ id: 'u2', language_selected_at: null }],
        error: null,
      }),
    ],
    [
      'throws',
      async () => {
        throw new TypeError('Failed to fetch')
      },
    ],
  ])('writes nothing when looking up the version %s', async (_name, answer) => {
    const c = accountClient(session)
    c.__answerParentsVersion(answer)
    expect(await updateLanguage(client(c), 'ta')).toEqual(failed)
    expect(c.__calls.updates).toEqual([])
  })
})

// ACC-10 / D5: what counts as the grown-up's chosen language, and reading it.
describe('chosenLanguage (ACC-10)', () => {
  const at = '2026-11-27T10:00:00Z'
  it.each([
    ['en', at, 'en'],
    ['ta', at, 'ta'],
    ['ar', null, 'ar'],
    ['en', null, null],
    ['de', at, null],
    ['zh-Hant', null, null],
    [null, at, null],
    [7, null, null],
  ])('%s marked %s means %s', (language, selected, expected) => {
    expect(chosenLanguage({ language, language_selected_at: selected })).toBe(
      expected,
    )
  })
})

describe('readLanguage (ACC-10)', () => {
  const session = { sessionUser: { id: 'u1' } }
  const account = { language: 'ta', language_selected_at: null }

  it('reads the signed-in account only', async () => {
    const c = accountClient({ ...session, account })
    expect(await readLanguage(client(c), 'u1')).toEqual({
      ok: true,
      language: 'ta',
    })
    expect(c.__calls.reads).toEqual(['u1'])
  })

  it('reads nothing for a session that has changed, or none', async () => {
    const c = accountClient({ ...session, account })
    expect(await readLanguage(client(c), 'someone-else')).toEqual({ ok: false })
    expect(await readLanguage(client(accountClient()), 'u1')).toEqual({
      ok: false,
    })
    expect(c.__calls.reads).toEqual([])
  })

  it.each([
    ['no row', { data: [], error: null }],
    ['an error', { data: null, error: { message: 'permission denied' } }],
    ['another row', { data: [{ id: 'u2', language: 'ta' }], error: null }],
  ])('fails on %s without passing database text on', async (_n, answer) => {
    const c = accountClient(session)
    c.__answerParentsRead(async () => answer)
    expect(await readLanguage(client(c), 'u1')).toEqual({ ok: false })
  })

  it('fails when the request throws', async () => {
    const c = accountClient(session)
    c.__answerParentsRead(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await readLanguage(client(c), 'u1')).toEqual({ ok: false })
  })
})

describe('deleteAccount', () => {
  it('invokes the edge function then signs out', async () => {
    const c = fakeClient()
    c.functions.invoke.mockResolvedValue({ error: null })
    const result = await deleteAccount(client(c))
    expect(result.ok).toBe(true)
    expect(c.functions.invoke).toHaveBeenCalledWith('delete-account')
    expect(c.auth.signOut).toHaveBeenCalled()
  })

  it('does not sign out when the function fails', async () => {
    const c = fakeClient()
    c.functions.invoke.mockResolvedValue({ error: { message: 'nope' } })
    const result = await deleteAccount(client(c))
    expect(result.ok).toBe(false)
    expect(c.auth.signOut).not.toHaveBeenCalled()
  })
})

describe('signOut', () => {
  it('delegates to the client', async () => {
    const c = fakeClient()
    await signOut(client(c))
    expect(c.auth.signOut).toHaveBeenCalled()
  })
})

describe('auth result codes (localizable)', () => {
  it('maps failures to stable codes', async () => {
    const c = fakeClient()
    expect((await signIn(client(c), { email: '', password: 'x' })).code).toBe(
      'emailRequired',
    )
    expect(
      (await signIn(client(c), { email: 'nope', password: 'x' })).code,
    ).toBe('emailInvalid')
    expect(
      (await signUp(client(c), { email: 'a@b.co', password: 'short' })).code,
    ).toBe('passwordShort')
    c.auth.signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { message: 'bad' },
    })
    expect(
      (await signIn(client(c), { email: 'a@b.co', password: 'whatever1' }))
        .code,
    ).toBe('invalid')
    c.auth.signUp.mockResolvedValue({
      data: {},
      error: { message: 'User already registered' },
    })
    expect(
      (await signUp(client(c), { email: 'a@b.co', password: 'long-enough-1' }))
        .code,
    ).toBe('duplicate')
  })
  it('sends the confirmation link back to the account page', async () => {
    const c = fakeClient()
    c.auth.signUp.mockResolvedValue({
      data: { user: { id: 'u' }, session: null },
      error: null,
    })
    await signUp(client(c), { email: 'a@b.co', password: 'long-enough-1' })
    expect(c.auth.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { emailRedirectTo: `${window.location.origin}/parent` },
      }),
    )
  })
})

describe('requestPasswordReset', () => {
  it('asks Supabase to email a link that returns to /parent/reset', async () => {
    const c = fakeClient()
    c.auth.resetPasswordForEmail.mockResolvedValue({ error: null })
    const r = await requestPasswordReset(
      client(c),
      ' a@b.co ',
      'https://staging.example',
    )
    expect(r.ok).toBe(true)
    expect(c.auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', {
      redirectTo: 'https://staging.example/parent/reset',
    })
  })
  it('rejects malformed email without calling Supabase', async () => {
    const c = fakeClient()
    const r = await requestPasswordReset(client(c), 'not-an-email')
    expect(r).toMatchObject({ ok: false, code: 'emailInvalid' })
    expect(c.auth.resetPasswordForEmail).not.toHaveBeenCalled()
  })
  it('reports a failed request generically (never says whether the account exists)', async () => {
    const c = fakeClient()
    c.auth.resetPasswordForEmail.mockResolvedValue({
      error: { message: 'rate limit' },
    })
    expect(await requestPasswordReset(client(c), 'a@b.co')).toMatchObject({
      ok: false,
      code: 'generic',
    })
  })
})

const sessionFor = (id: string | null) => ({
  data: {
    session: id ? { user: { id, email: 'parent@b.co' } } : null,
  },
})

describe('completePasswordRecovery (ACC-3)', () => {
  const run = (
    c: ReturnType<typeof fakeClient>,
    password = 'a-long-new-password',
  ) => completePasswordRecovery(client(c), password, 'u1')

  it('saves the new password for the recovery user, without the old one', async () => {
    const c = fakeClient()
    c.auth.getSession.mockResolvedValue(sessionFor('u1'))
    c.auth.updateUser.mockResolvedValue({ error: null })
    expect((await run(c)).ok).toBe(true)
    expect(c.auth.updateUser).toHaveBeenCalledWith({
      password: 'a-long-new-password',
    })
    expect(c.auth.signInWithPassword).not.toHaveBeenCalled()
  })
  it.each([
    ['there is no session', null],
    ['the session belongs to someone else', 'u2'],
  ])('refuses when %s', async (_name, id) => {
    const c = fakeClient()
    c.auth.getSession.mockResolvedValue(sessionFor(id))
    expect(await run(c)).toMatchObject({ ok: false, code: 'recoveryRequired' })
    expect(c.auth.updateUser).not.toHaveBeenCalled()
  })
  it('rejects a short password locally', async () => {
    const c = fakeClient()
    expect(await run(c, 'short')).toMatchObject({ code: 'passwordShort' })
    expect(c.auth.updateUser).not.toHaveBeenCalled()
  })
  it('surfaces a server failure as generic', async () => {
    const c = fakeClient()
    c.auth.getSession.mockResolvedValue(sessionFor('u1'))
    c.auth.updateUser.mockResolvedValue({ error: { message: 'same password' } })
    expect(await run(c)).toMatchObject({ ok: false, code: 'generic' })
  })
})

describe('changePassword (ACC-7)', () => {
  const good = {
    currentPassword: 'old-password-1',
    newPassword: 'a-long-new-password',
  }
  const signedIn = () => {
    const c = fakeClient()
    c.auth.getSession.mockResolvedValue(sessionFor('u1'))
    c.auth.signInWithPassword.mockResolvedValue({ error: null })
    c.auth.updateUser.mockResolvedValue({ error: null })
    return c
  }

  it('reauthenticates, then updates and sends the current password to the server', async () => {
    const c = signedIn()
    expect((await changePassword(client(c), good)).ok).toBe(true)
    expect(c.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'parent@b.co',
      password: 'old-password-1',
    })
    expect(c.auth.updateUser).toHaveBeenCalledWith({
      password: 'a-long-new-password',
      current_password: 'old-password-1',
    })
    expect(c.auth.signInWithPassword.mock.invocationCallOrder[0]!).toBeLessThan(
      c.auth.updateUser.mock.invocationCallOrder[0]!,
    )
  })
  it('requires the current password', async () => {
    const c = signedIn()
    expect(
      await changePassword(client(c), { ...good, currentPassword: '' }),
    ).toMatchObject({ ok: false, code: 'currentPasswordRequired' })
    expect(c.auth.signInWithPassword).not.toHaveBeenCalled()
    expect(c.auth.updateUser).not.toHaveBeenCalled()
  })
  it('requires eight characters for the new one', async () => {
    const c = signedIn()
    expect(
      await changePassword(client(c), { ...good, newPassword: '1234567' }),
    ).toMatchObject({ ok: false, code: 'passwordShort' })
    expect(c.auth.updateUser).not.toHaveBeenCalled()
  })
  it.each([
    ['invalid_credentials', 'currentPasswordWrong'],
    ['over_request_rate_limit', 'generic'],
  ])(
    'does not update when reauthentication fails (%s)',
    async (error, code) => {
      const c = signedIn()
      c.auth.signInWithPassword.mockResolvedValue({
        error: { code: error, message: 'x' },
      })
      expect(await changePassword(client(c), good)).toMatchObject({
        ok: false,
        code,
      })
      expect(c.auth.updateUser).not.toHaveBeenCalled()
    },
  )
  it('does nothing without a session', async () => {
    const c = signedIn()
    c.auth.getSession.mockResolvedValue(sessionFor(null))
    expect((await changePassword(client(c), good)).ok).toBe(false)
    expect(c.auth.signInWithPassword).not.toHaveBeenCalled()
    expect(c.auth.updateUser).not.toHaveBeenCalled()
  })
})
