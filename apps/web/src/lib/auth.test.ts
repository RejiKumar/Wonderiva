import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  deleteAccount,
  signIn,
  signOut,
  signUp,
  updateLanguage,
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
    expect(c.auth.signUp).toHaveBeenCalledWith({
      email: 'parent@b.co',
      password: 'correct-horse-1',
    })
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
