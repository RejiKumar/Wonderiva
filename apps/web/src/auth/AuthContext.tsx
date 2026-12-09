import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  readLanguage as libReadLanguage,
  type SavedLanguage,
  type SaveOrder,
  changePassword as libChangePassword,
  completePasswordRecovery as libCompletePasswordRecovery,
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
  updateLanguage: (
    language: string,
    expectedUserId?: string,
    order?: SaveOrder,
  ) => Promise<AuthResult>
  /** Who is signed in, known as soon as the client says so, before any screen has taken it in. */
  currentUserId: () => string | null
  /** The signed-in account's saved interface language (ACC-10). */
  readLanguage: (expectedUserId: string) => Promise<SavedLanguage>
  /**
   * true only while the current session is the one a password-recovery link created (ACC-3). Held in memory:
   * it ends on sign-out, on save, on any other sign-in, on reload and on a back/forward-cache restore.
   */
  recovery: boolean
  requestPasswordReset: (email: string) => Promise<AuthResult>
  /** Recovery only: new password without the old one. */
  completePasswordRecovery: (password: string) => Promise<AuthResult>
  /** Ordinary signed-in change: the current password is required (ACC-7). */
  changePassword: (input: {
    currentPassword: string
    newPassword: string
  }) => Promise<AuthResult>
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
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null)
  const recovery = recoveryUserId !== null && user?.id === recoveryUserId
  const signedIn = useRef<string | null>(null)
  const currentUserId = useCallback(() => signedIn.current, [])

  useEffect(() => {
    if (!resolved) return
    let cancelled = false
    const apply = (next: { id: string; email?: string } | null) => {
      if (cancelled) return
      signedIn.current = next?.id ?? null
      setUser(next ? toAuthUser(next) : null)
      setStatus(next ? 'signedIn' : 'signedOut')
    }
    const readSession = () =>
      void resolved.auth.getSession().then(({ data }) => {
        apply(data.session?.user ?? null)
      })
    readSession()
    const {
      data: { subscription },
    } = resolved.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id ?? null
      if (event === 'PASSWORD_RECOVERY') setRecoveryUserId(userId)
      // Any event without that same user (sign-out, another account) ends recovery for good.
      else setRecoveryUserId((current) => (current === userId ? current : null))
      apply(session?.user ?? null)
    })
    // A page restored by Back/Forward keeps its old memory: forget recovery and re-read the session.
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      setRecoveryUserId(null)
      readSession()
    }
    window.addEventListener('pageshow', onPageShow)
    return () => {
      cancelled = true
      subscription.unsubscribe()
      window.removeEventListener('pageshow', onPageShow)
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
        signedIn.current = result.userId
        setRecoveryUserId(null)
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
        signedIn.current = result.userId
        setRecoveryUserId(null)
        setUser({ id: result.userId, email: input.email.trim() })
        setStatus('signedIn')
      }
      return result
    },
    [resolved],
  )

  const signOut = useCallback(async () => {
    setRecoveryUserId(null) // first, so it is gone even if the request fails
    if (resolved) await libSignOut(resolved)
    signedIn.current = null
    setUser(null)
    setStatus('signedOut')
  }, [resolved])

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    if (!resolved)
      return { ok: false, message: NOT_CONFIGURED_ERROR, code: 'notConfigured' }
    const result = await libDeleteAccount(resolved)
    if (result.ok) {
      signedIn.current = null
      setRecoveryUserId(null)
      setUser(null)
      setStatus('signedOut')
    }
    return result
  }, [resolved])

  const updateLanguage = useCallback(
    async (
      language: string,
      expectedUserId?: string,
      order?: SaveOrder,
    ): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      return libUpdateLanguage(resolved, language, expectedUserId, order)
    },
    [resolved],
  )

  const readLanguage = useCallback(
    async (expectedUserId: string): Promise<SavedLanguage> =>
      resolved ? libReadLanguage(resolved, expectedUserId) : { ok: false },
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

  const completePasswordRecovery = useCallback(
    async (password: string): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      if (!recovery || !recoveryUserId)
        return { ok: false, code: 'recoveryRequired' }
      const result = await libCompletePasswordRecovery(
        resolved,
        password,
        recoveryUserId,
      )
      if (result.ok || result.code === 'recoveryRequired')
        setRecoveryUserId(null)
      return result
    },
    [resolved, recovery, recoveryUserId],
  )

  const changePassword = useCallback(
    async (input: {
      currentPassword: string
      newPassword: string
    }): Promise<AuthResult> => {
      if (!resolved)
        return {
          ok: false,
          message: NOT_CONFIGURED_ERROR,
          code: 'notConfigured',
        }
      return libChangePassword(resolved, input)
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
      currentUserId,
      readLanguage,
      recovery,
      requestPasswordReset,
      completePasswordRecovery,
      changePassword,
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
      currentUserId,
      readLanguage,
      recovery,
      requestPasswordReset,
      completePasswordRecovery,
      changePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
