import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import Button from '../components/Button'
import TextField from '../components/TextField'
import { authMessage } from '../lib/authMessage'

type Mode = 'signIn' | 'signUp' | 'reset'

export default function SignInScreen() {
  const { t } = useTranslation()
  const { signIn, signUp, requestPasswordReset, configError } = useAuth()
  const [mode, setMode] = useState<Mode>('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setBusy(true)
    const input = { email, password }
    const result =
      mode === 'reset'
        ? await requestPasswordReset(email)
        : mode === 'signIn'
          ? await signIn(input)
          : await signUp(input)
    setBusy(false)
    if (!result.ok) {
      setError(authMessage(t, result))
      return
    }
    if (mode === 'reset') setNotice(t('auth.resetSent'))
    else if (result.message === 'CHECK_EMAIL_CONFIRMATION')
      setNotice(t('auth.checkEmail'))
  }

  function switchMode() {
    setMode((m) => (m === 'signIn' ? 'signUp' : 'signIn'))
    setError(null)
    setNotice(null)
  }

  function openReset() {
    setMode('reset')
    setError(null)
    setNotice(null)
  }

  return (
    <main
      data-testid="sign-in"
      className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6 text-[var(--color-text)]"
    >
      <section className="rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-paper)] p-6 shadow-[var(--shadow-2)] [overflow-wrap:break-word]">
        <h1 className="text-[length:var(--text-xl)] font-bold">
          {mode === 'signIn'
            ? t('auth.signIn')
            : mode === 'signUp'
              ? t('auth.signUp')
              : t('auth.resetTitle')}
        </h1>
        {configError ? (
          <p
            data-testid="config-error"
            role="alert"
            className="mt-2 text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]"
          >
            {configError}
          </p>
        ) : null}
        <form onSubmit={submit} className="mt-4 space-y-3">
          <TextField
            data-testid="email-input"
            label={t('auth.email')}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {mode !== 'reset' ? (
            <>
              <TextField
                data-testid="password-input"
                label={t('auth.password')}
                type="password"
                autoComplete={
                  mode === 'signIn' ? 'current-password' : 'new-password'
                }
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <p className="text-[length:var(--text-sm)]">
                {t('auth.passwordRule')}
              </p>
            </>
          ) : null}
          {error ? (
            <p
              data-testid="auth-error"
              role="alert"
              className="text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]"
            >
              {error}
            </p>
          ) : null}
          {notice ? (
            <p
              data-testid="auth-notice"
              className="text-[length:var(--text-sm)]"
            >
              {notice}
            </p>
          ) : null}
          <Button
            data-testid="auth-submit"
            type="submit"
            variant="parent"
            disabled={busy}
          >
            {mode === 'signIn'
              ? t('auth.signIn')
              : mode === 'signUp'
                ? t('auth.signUp')
                : t('auth.resetSend')}
          </Button>
        </form>
        <button
          data-testid="auth-switch"
          type="button"
          onClick={switchMode}
          className="mt-4 inline-flex min-h-[var(--hit-min-parent)] items-center text-[length:var(--text-base)] underline"
        >
          {mode === 'signIn'
            ? t('auth.newHere')
            : mode === 'signUp'
              ? t('auth.haveAccount')
              : t('auth.backToSignIn')}
        </button>
        {mode === 'signIn' ? (
          <button
            data-testid="auth-forgot"
            type="button"
            onClick={openReset}
            className="mt-1 inline-flex min-h-[var(--hit-min-parent)] items-center text-[length:var(--text-base)] underline"
          >
            {t('auth.forgot')}
          </button>
        ) : null}
      </section>
    </main>
  )
}
