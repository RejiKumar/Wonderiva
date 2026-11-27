import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getSupabase, supabaseConfigured } from '../lib/supabase'
import {
  deleteAccount as libDeleteAccount,
  signIn as libSignIn,
  signOut as libSignOut,
  signUp as libSignUp,
  requestPasswordReset as libRequestPasswordReset,
  updateLanguage as libUpdateLanguage,
  updatePassword as libUpdatePassword,
  NOT_CONFIGURED_ERROR,
  type AuthResult,
} from '../lib/auth'
import type { SignInInput, SignUpInput } from '../lib/types'

export interface AuthUser {
  id: string
  email: string
}

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn'

export interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  client: SupabaseClient | null
  configError: string | null
  signIn: (input: SignInInput) => Promise<AuthResult>
  signUp: (input: SignUpInput) => Promise<AuthResult>
  signOut: () => Promise<void>
  deleteAccount: () => Promise<AuthResult>
  updateLanguage: (language: string) => Promise<AuthResult>
  /** true while the user arrived through a password-recovery link */
  recovery: boolean
  requestPasswordReset: (email: string) => Promise<AuthResult>
  updatePassword: (password: string) => Promise<AuthResult>
}

const AuthContext = createContext<AuthContextValue | null>(null)

function toAuthUser(user: { id: string; email?: string }): AuthUser {
  return { id: user.id, email: user.email ?? '' }
}

export function AuthProvider({
  client,
  children,
}: {
  client?: SupabaseClient
  children: ReactNode
}) {
  const resolved: SupabaseClient | null =
    client ?? (supabaseConfigured ? getSupabase() : null)
  const [status, setStatus] = useState<AuthStatus>(
    resolved ? 'loading' : 'signedOut',
  )
  const [user, setUser] = useState<AuthUser | null>(null)
  const [recovery, setRecovery] = useState(false)

  useEffect(() => {
    if (!resolved) return
    let cancelled = false
    const apply = (next: { id: string; email?: string } | null) => {
      if (cancelled) return
      setUser(next ? toAuthUser(next) : null)
      setStatus(next ? 'signedIn' : 'signedOut')
    }
    void resolved.auth.getSession().then(({ data }) => {
      apply(data.session?.user ?? null)
    })
    const {
      data: { subscription },
    } = resolved.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      apply(session?.user ?? null)
    })
    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [resolved])

  const signIn = useCallback(
    async (input: SignInInput): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      const result = await libSignIn(resolved, input)
      if (result.ok && result.userId) {
        setUser({ id: result.userId, email: input.email.trim() })
        setStatus('signedIn')
      }
      return result
    },
    [resolved],
  )

  const signUp = useCallback(
    async (input: SignUpInput): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      const result = await libSignUp(resolved, input)
      if (result.ok && result.userId) {
        setUser({ id: result.userId, email: input.email.trim() })
        setStatus('signedIn')
      }
      return result
    },
    [resolved],
  )

  const signOut = useCallback(async () => {
    if (resolved) await libSignOut(resolved)
    setUser(null)
    setStatus('signedOut')
  }, [resolved])

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    if (!resolved)
      return { ok: false, message: NOT_CONFIGURED_ERROR, code: 'notConfigured' }
    const result = await libDeleteAccount(resolved)
    if (result.ok) {
      setUser(null)
      setStatus('signedOut')
    }
    return result
  }, [resolved])

  const updateLanguage = useCallback(
    async (language: string): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      return libUpdateLanguage(resolved, language)
    },
    [resolved],
  )

  const requestPasswordReset = useCallback(
    async (email: string): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      return libRequestPasswordReset(resolved, email)
    },
    [resolved],
  )

  const updatePassword = useCallback(
    async (password: string): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      const result = await libUpdatePassword(resolved, password)
      if (result.ok) setRecovery(false)
      return result
    },
    [resolved],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      client: resolved,
      configError: resolved ? null : NOT_CONFIGURED_ERROR,
      signIn,
      signUp,
      signOut,
      deleteAccount,
      updateLanguage,
      recovery,
      requestPasswordReset,
      updatePassword,
    }),
    [
      status,
      user,
      resolved,
      signIn,
      signUp,
      signOut,
      deleteAccount,
      updateLanguage,
      recovery,
      requestPasswordReset,
      updatePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
