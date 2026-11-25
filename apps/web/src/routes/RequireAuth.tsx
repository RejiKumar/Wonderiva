import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import SignInScreen from './SignInScreen'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { status } = useAuth()

  if (status === 'loading')
    return (
      <main
        data-testid="auth-loading"
        className="mx-auto flex min-h-dvh max-w-sm items-center justify-center p-6"
      >
        <p className="text-[length:var(--text-base)] text-[var(--color-text)]">
          {t('auth.loading')}
        </p>
      </main>
    )

  if (status === 'signedOut') return <SignInScreen />

  return <>{children}</>
}
