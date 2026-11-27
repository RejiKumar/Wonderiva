import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import Button from '../components/Button'
import TextField from '../components/TextField'
import { authMessage } from '../lib/authMessage'

/**
 * Landing page for the password-recovery email link (`/parent/reset`).
 * The form exists only for the recovery session that link creates (ACC-3). Any other visitor, signed in
 * or not, is told the link is invalid; a signed-in grown-up changes the password in the account area.
 */
export default function ResetPassword() {
  const { t } = useTranslation()
  const { status, recovery, completePasswordRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    const result = await completePasswordRecovery(password)
    setBusy(false)
    setPassword(result.ok ? '' : password)
    if (!result.ok) setError(authMessage(t, result))
    else setDone(true)
  }

  const shell = (children: React.ReactNode) => (
    <main
      data-testid="reset-password"
      className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6 text-[var(--color-text)]"
    >
      <section className="rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-paper)] p-6 shadow-[var(--shadow-2)] [overflow-wrap:break-word]">
        <h1 className="text-[length:var(--text-xl)] font-bold">
          {t('auth.resetTitle')}
        </h1>
        {children}
      </section>
    </main>
  )

  if (status === 'loading')
    return shell(<p className="mt-3">{t('auth.loading')}</p>)

  // Checked before `recovery`, which ends as soon as the new password is saved.
  if (done)
    return shell(
      <>
        <p data-testid="reset-done" role="status" className="mt-3">
          {t('auth.passwordUpdated')}
        </p>
        <Link
          to="/parent"
          className="mt-4 inline-flex min-h-[var(--hit-min-parent)] items-center underline"
        >
          {t('nav.parentArea')}
        </Link>
      </>,
    )

  if (!recovery)
    return shell(
      <>
        <p
          role="alert"
          data-testid="reset-invalid"
          className="mt-3 text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]"
        >
          {t('auth.resetInvalid')}
        </p>
        <Link
          to="/parent"
          className="mt-4 inline-flex min-h-[var(--hit-min-parent)] items-center underline"
        >
          {status === 'signedIn' ? t('nav.parentArea') : t('auth.backToSignIn')}
        </Link>
      </>,
    )

  return shell(
    <form onSubmit={submit} className="mt-4 space-y-3">
      <TextField
        data-testid="new-password-input"
        label={t('auth.newPassword')}
        type="password"
        autoComplete="new-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <p className="text-[length:var(--text-sm)]">{t('auth.passwordRule')}</p>
      {error ? (
        <p
          data-testid="reset-error"
          role="alert"
          className="text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]"
        >
          {error}
        </p>
      ) : null}
      <Button
        data-testid="reset-submit"
        type="submit"
        variant="parent"
        disabled={busy}
      >
        {t('auth.updatePassword')}
      </Button>
    </form>,
  )
}
