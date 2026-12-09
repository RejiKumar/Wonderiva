import type { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_LANGUAGE, isSupported } from '../i18n/languages'
import {
  validateEmail,
  validatePassword,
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

/** Stable machine-readable outcome; the UI maps it to a localized string (I18N, MOD-PARENT). */
export type AuthCode =
  | 'invalid'
  | 'duplicate'
  | 'notConfigured'
  | 'emailRequired'
  | 'emailInvalid'
  | 'passwordShort'
  | 'passwordRequired'
  | 'currentPasswordRequired'
  | 'currentPasswordWrong'
  | 'recoveryRequired'
  | 'generic'

export interface AuthResult {
  ok: boolean
  message?: string
  code?: AuthCode
  userId?: string
}

const VALIDATION_CODES: Array<[RegExp, AuthCode]> = [
  [/^Email is required/, 'emailRequired'],
  [/^Enter a valid email/, 'emailInvalid'],
  [/^Password must be at least/, 'passwordShort'],
  [/^Password is required/, 'passwordRequired'],
]
function validationFailure(message: string): AuthResult {
  const code = VALIDATION_CODES.find(([re]) => re.test(message))?.[1]
  return { ok: false, message, code }
}

export async function signUp(
  client: SupabaseClient,
  input: SignUpInput,
): Promise<AuthResult> {
  const invalid = validateSignUp(input)
  if (invalid) return validationFailure(invalid)
  const { data, error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    // The confirmation link returns the grown-up to the account page.
    options: { emailRedirectTo: `${window.location.origin}/parent` },
  })
  if (error) {
    if (/already registered|already been registered/i.test(error.message))
      return { ok: false, message: DUPLICATE_EMAIL_ERROR, code: 'duplicate' }
    return { ok: false, message: error.message, code: 'generic' }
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
  if (invalid) return validationFailure(invalid)
  const { data, error } = await client.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  })
  // Unknown email and wrong password must be indistinguishable (spec).
  if (error) return { ok: false, message: GENERIC_AUTH_ERROR, code: 'invalid' }
  return { ok: true, userId: data.user.id }
}

export async function signOut(client: SupabaseClient): Promise<void> {
  await client.auth.signOut()
}

/**
 * Sends a password-recovery email. The outcome never reveals whether the address has an account
 * (Supabase also answers success for unknown emails); only malformed input or a failed request is reported.
 */
export async function requestPasswordReset(
  client: SupabaseClient,
  email: string,
  origin: string = window.location.origin,
): Promise<AuthResult> {
  const invalid = validateEmail(email)
  if (invalid) return validationFailure(invalid)
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${origin}/parent/reset`,
  })
  if (error) return { ok: false, message: error.message, code: 'generic' }
  return { ok: true }
}

/**
 * Password RECOVERY (ACC-3): sets a new password without the old one. Only for the session created by a
 * recovery link, so the stored session must still belong to the user that link signed in.
 */
export async function completePasswordRecovery(
  client: SupabaseClient,
  password: string,
  recoveryUserId: string,
): Promise<AuthResult> {
  const invalid = validatePassword(password)
  if (invalid) return validationFailure(invalid)
  const { data } = await client.auth.getSession()
  if (data.session?.user.id !== recoveryUserId)
    return { ok: false, code: 'recoveryRequired' }
  const { error } = await client.auth.updateUser({ password })
  if (error) return { ok: false, message: error.message, code: 'generic' }
  return { ok: true }
}

/**
 * Ordinary password change by a signed-in grown-up (ACC-7). The current password is checked by signing in
 * again, and is also sent with the update so the server can enforce it (`require_current_password`).
 */
export async function changePassword(
  client: SupabaseClient,
  input: { currentPassword: string; newPassword: string },
): Promise<AuthResult> {
  if (!input.currentPassword)
    return { ok: false, code: 'currentPasswordRequired' }
  const invalid = validatePassword(input.newPassword)
  if (invalid) return validationFailure(invalid)
  const { data } = await client.auth.getSession()
  const email = data.session?.user.email
  if (!email) return { ok: false, code: 'generic' }
  const reauth = await client.auth.signInWithPassword({
    email,
    password: input.currentPassword,
  })
  if (reauth.error)
    return {
      ok: false,
      message: reauth.error.message,
      // A rate limit or outage must not be reported as a wrong password.
      code:
        reauth.error.code === 'invalid_credentials'
          ? 'currentPasswordWrong'
          : 'generic',
    }
  const { error } = await client.auth.updateUser({
    password: input.newPassword,
    current_password: input.currentPassword,
  })
  if (error) return { ok: false, message: error.message, code: 'generic' }
  return { ok: true }
}

async function currentUserId(client: SupabaseClient): Promise<string | null> {
  const { data } = await client.auth.getUser()
  return data.user?.id ?? null
}

/** Where one save stands among the others of its session. */
export interface SaveOrder {
  /** False once a newer choice has replaced this one: it is then not written. */
  wanted: () => boolean
  /**
   * True if an earlier write of this session was still unanswered when this one was made. Only then is a version
   * that moves under this save taken to be that write arriving, and the save tried again. Otherwise someone else
   * has chosen since, and this choice does not replace theirs.
   */
  overtaking: boolean
}

const ALONE: SaveOrder = { wanted: () => true, overtaking: false }

/** How often one save looks again after finding that the choice was stored by an earlier write meanwhile. */
const SAVE_ATTEMPTS = 5

/**
 * When the account's choice was last recorded (`parents.language_selected_at`, set by the database on every
 * write of the language), exactly as the database words it. Null inside: no choice recorded. Null: unknown.
 */
async function choiceVersion(
  client: SupabaseClient,
  userId: string,
): Promise<{ at: string | null } | null> {
  const { data, error } = await client
    .from('parents')
    .select('id, language_selected_at')
    .eq('id', userId)
  const row = data?.length === 1 ? data[0] : null
  if (error || row?.id !== userId) return null
  return { at: (row.language_selected_at as string | null) ?? null }
}

/**
 * ACC-4: success means the account row came back holding the new value. An update that matches no row is
 * not an error to the database, so the returned row is what proves the save. Database text is not passed on.
 *
 * A write may never be answered, and giving up on it here would not stop the database from applying it later. So
 * every write names the version it replaces: once a newer choice has been stored, an older write matches no row,
 * whenever it arrives (I18N-9). A write refused because an earlier one of this session moved the version is tried
 * again, while it is still the one wanted.
 */
export async function updateLanguage(
  client: SupabaseClient,
  language: string,
  /** The account the choice was made in; nothing is written if another one is signed in by now. */
  expectedUserId?: string,
  { wanted, overtaking }: SaveOrder = ALONE,
): Promise<AuthResult> {
  const failed: AuthResult = { ok: false, code: 'generic' }
  try {
    const userId = await currentUserId(client)
    if (!userId)
      return { ok: false, message: GENERIC_AUTH_ERROR, code: 'invalid' }
    if (expectedUserId && expectedUserId !== userId) return failed
    let version = await choiceVersion(client, userId)
    for (let attempt = 0; version && attempt < SAVE_ATTEMPTS; attempt++) {
      // Asked after the version was read: a newer choice made from here on is stored over this one, never under.
      if (!wanted()) return failed
      const write = client.from('parents').update({ language }).eq('id', userId)
      const { data, error } = await (
        version.at === null
          ? write.is('language_selected_at', null)
          : write.eq('language_selected_at', version.at)
      ).select('id, language')
      if (error) return failed
      if (data?.length) {
        const row = data.length === 1 ? data[0] : null
        return row?.id === userId && row.language === language
          ? { ok: true }
          : failed
      }
      // No row: either the account refuses, or another write got there since the version was read.
      if (!overtaking) return failed
      const now: { at: string | null } | null = await choiceVersion(
        client,
        userId,
      )
      if (!now || now.at === version.at) return failed
      version = now
    }
    return failed
  } catch {
    return failed
  }
}

export type SavedLanguage =
  { ok: true; language: string | null } | { ok: false }

/**
 * ACC-10 / D5: the language the grown-up chose, or null. A recorded choice counts, English included. Without a
 * record, another language than English was still written on purpose; English is the column default, so it
 * says nothing. Codes the app does not offer count as nothing.
 */
export function chosenLanguage(row: {
  language: unknown
  language_selected_at?: unknown
}): string | null {
  const { language } = row
  if (typeof language !== 'string' || !isSupported(language)) return null
  if (row.language_selected_at) return language
  return language === DEFAULT_LANGUAGE ? null : language
}

/** Reads the signed-in account's saved language. Never writes; database text is not passed on. */
export async function readLanguage(
  client: SupabaseClient,
  /** The account the screen is for; nothing is read if another one is signed in by now. */
  expectedUserId: string,
): Promise<SavedLanguage> {
  try {
    const userId = await currentUserId(client)
    if (userId !== expectedUserId) return { ok: false }
    const { data, error } = await client
      .from('parents')
      .select('id, language, language_selected_at')
      .eq('id', userId)
    const row = data?.length === 1 ? data[0] : null
    if (error || row?.id !== userId) return { ok: false }
    return { ok: true, language: chosenLanguage(row) }
  } catch {
    return { ok: false }
  }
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
