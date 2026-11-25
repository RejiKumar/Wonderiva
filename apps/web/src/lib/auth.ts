import type { SupabaseClient } from '@supabase/supabase-js'
import {
  validateSignIn,
  validateSignUp,
  type SignInInput,
  type SignUpInput,
} from './types'

export const GENERIC_AUTH_ERROR = 'Incorrect email or password.'
export const DUPLICATE_EMAIL_ERROR =
  'An account with this email already exists.'
export const NOT_CONFIGURED_ERROR =
  'App is not connected yet. Ask a grown-up to finish setup.'

export interface AuthResult {
  ok: boolean
  message?: string
  userId?: string
}

export async function signUp(
  client: SupabaseClient,
  input: SignUpInput,
): Promise<AuthResult> {
  const invalid = validateSignUp(input)
  if (invalid) return { ok: false, message: invalid }
  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
  })
  if (error) {
    if (/already registered|already been registered/i.test(error.message))
      return { ok: false, message: DUPLICATE_EMAIL_ERROR }
    return { ok: false, message: error.message }
  }
  // With email confirmation enabled Supabase returns no session here; the
  // caller shows the "check your email" path (see design A4).
  if (!data.session)
    return { ok: true, message: 'CHECK_EMAIL_CONFIRMATION' as string }
  return { ok: true, userId: data.user?.id }
}

export async function signIn(
  client: SupabaseClient,
  input: SignInInput,
): Promise<AuthResult> {
  const invalid = validateSignIn(input)
  if (invalid) return { ok: false, message: invalid }
  const { data, error } = await client.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  })
  // Unknown email and wrong password must be indistinguishable (spec).
  if (error) return { ok: false, message: GENERIC_AUTH_ERROR }
  return { ok: true, userId: data.user.id }
}

export async function signOut(client: SupabaseClient): Promise<void> {
  await client.auth.signOut()
}

async function currentUserId(client: SupabaseClient): Promise<string | null> {
  const { data } = await client.auth.getUser()
  return data.user?.id ?? null
}

export async function updateLanguage(
  client: SupabaseClient,
  language: string,
): Promise<AuthResult> {
  const userId = await currentUserId(client)
  if (!userId) return { ok: false, message: GENERIC_AUTH_ERROR }
  const { error } = await client
    .from('parents')
    .update({ language })
    .eq('id', userId)
  if (error) return { ok: false, message: error.message }
  return { ok: true }
}

export async function deleteAccount(
  client: SupabaseClient,
): Promise<AuthResult> {
  const { error } = await client.functions.invoke('delete-account')
  if (error)
    return {
      ok: false,
      message: 'Could not delete the account. Please try again.',
    }
  await client.auth.signOut()
  return { ok: true }
}
