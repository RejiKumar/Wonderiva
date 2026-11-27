import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  deleteAccount,
  signIn,
  signOut,
  requestPasswordReset,
  signUp,
  updateLanguage,
  updatePassword,
  GENERIC_AUTH_ERROR,
  DUPLICATE_EMAIL_ERROR,
} from './auth'

function fakeClient() {
  return {
    auth: {
      signUp: vi.fn(),
      signInWithPassword: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getUser: vi.fn(),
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

describe('updateLanguage', () => {
  it('persists language on the parents row', async () => {
    const c = fakeClient()
    c.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    const eq = vi.fn().mockResolvedValue({ error: null })
    const update = vi.fn().mockReturnValue({ eq })
    c.from.mockReturnValue({ update })

    const result = await updateLanguage(client(c), 'en')

    expect(result.ok).toBe(true)
    expect(update).toHaveBeenCalledWith({ language: 'en' })
    expect(eq).toHaveBeenCalledWith('id', 'u1')
  })

  it('fails when signed out', async () => {
    const c = fakeClient()
    c.auth.getUser.mockResolvedValue({ data: { user: null } })
    const result = await updateLanguage(client(c), 'en')
    expect(result.ok).toBe(false)
    expect(c.from).not.toHaveBeenCalled()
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

describe('updatePassword', () => {
  it('updates the password when valid', async () => {
    const c = fakeClient()
    c.auth.updateUser.mockResolvedValue({ error: null })
    expect((await updatePassword(client(c), 'a-long-new-password')).ok).toBe(
      true,
    )
    expect(c.auth.updateUser).toHaveBeenCalledWith({
      password: 'a-long-new-password',
    })
  })
  it('rejects a short password locally', async () => {
    const c = fakeClient()
    expect(await updatePassword(client(c), 'short')).toMatchObject({
      ok: false,
      code: 'passwordShort',
    })
    expect(c.auth.updateUser).not.toHaveBeenCalled()
  })
  it('surfaces a server failure as generic', async () => {
    const c = fakeClient()
    c.auth.updateUser.mockResolvedValue({ error: { message: 'same password' } })
    expect(
      await updatePassword(client(c), 'a-long-new-password'),
    ).toMatchObject({ ok: false, code: 'generic' })
  })
})
