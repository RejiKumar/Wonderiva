import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import Button from '../components/Button'
import TextField from '../components/TextField'
import { authMessage } from '../lib/authMessage'

/** ACC-7: a signed-in grown-up changes the password and must give the current one. */
export default function ChangePassword() {
  const { t } = useTranslation()
  const { changePassword } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setDone(false)
    setBusy(true)
    const result = await changePassword({ currentPassword, newPassword })
    setBusy(false)
    if (!result.ok) {
      setError(authMessage(t, result))
      return
    }
    setCurrentPassword('')
    setNewPassword('')
    setDone(true)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <TextField
        data-testid="change-current-input"
        label={t('auth.currentPassword')}
        type="password"
        autoComplete="current-password"
        required
        value={currentPassword}
        onChange={(e) => setCurrentPassword(e.target.value)}
      />
      <TextField
        data-testid="change-new-input"
        label={t('auth.newPassword')}
        type="password"
        autoComplete="new-password"
        required
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
      />
      <p className="text-[length:var(--text-sm)]">{t('auth.passwordRule')}</p>
      {error ? (
        <p
          data-testid="change-password-error"
          role="alert"
          className="text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]"
        >
          {error}
        </p>
      ) : null}
      {done ? (
        <p data-testid="change-password-done" role="status">
          {t('auth.passwordUpdated')}
        </p>
      ) : null}
      <Button
        data-testid="change-password-submit"
        type="submit"
        variant="parent"
        disabled={busy}
      >
        {t('auth.updatePassword')}
      </Button>
    </form>
  )
}
