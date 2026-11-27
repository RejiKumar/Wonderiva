import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import Button from '../components/Button'
import ParentPanel from '../components/ParentPanel'
import TextField from '../components/TextField'
import ChangePassword from './ChangePassword'
import { LANGUAGES } from '../i18n/languages'
import { loadLanguage } from '../i18n'
import { createChild, deleteChild, listChildren } from '../lib/children'
import { AGE_RANGES, type AgeRange, type ChildProfile } from '../lib/types'

/** The word a grown-up types to confirm account deletion. Not translated: it is compared literally. */
const DELETE_WORD = 'DELETE'

export default function ParentArea() {
  const { t, i18n } = useTranslation()
  const { client, user, signOut, updateLanguage, deleteAccount } = useAuth()
  const [profiles, setProfiles] = useState<ChildProfile[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)
  const [nickname, setNickname] = useState('')
  const [ageRange, setAgeRange] = useState<AgeRange>('4-6')
  const [formError, setFormError] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<ChildProfile | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  /** Choice being applied; otherwise the selector shows the language in use, however late it loaded. */
  const [pendingLanguage, setPendingLanguage] = useState<string | null>(null)
  const [languageStatus, setLanguageStatus] = useState<
    'saved' | 'failed' | null
  >(null)
  /** The language the account is known to hold (or showed before the first change), and request order. */
  const confirmedLanguage = useRef<{ value: string; order: number } | null>(
    null,
  )
  const languageOrder = useRef(0)
  const [accountConfirm, setAccountConfirm] = useState('')
  const [accountError, setAccountError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!client || !user) return
    try {
      setProfiles(await listChildren(client, user.id))
      setListError(null)
    } catch {
      setListError(t('parentArea.profilesError'))
    }
  }, [client, user, t])

  useEffect(() => {
    if (!client || !user) return
    let cancelled = false
    listChildren(client, user.id)
      .then((rows) => {
        if (!cancelled) {
          setProfiles(rows)
          setListError(null)
        }
      })
      .catch(() => {
        if (!cancelled) setListError(t('parentArea.profilesError'))
      })
    return () => {
      cancelled = true
    }
  }, [client, user, t])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!client || !user) return
    setFormError(null)
    const result = await createChild(client, user.id, { nickname, ageRange })
    if (!result.ok) {
      setFormError(result.message ?? t('parentArea.createError'))
      return
    }
    setNickname('')
    await refresh()
  }

  async function confirmDelete() {
    if (!client || !pendingDelete) return
    const result = await deleteChild(client, pendingDelete.id)
    setPendingDelete(null)
    if (!result.ok) {
      setDeleteError(t('auth.genericError'))
      return
    }
    setDeleteError(null)
    await refresh()
  }

  // ACC-4: the interface switches at once; "saved" is shown only when the account row confirms it, and a
  // failed save puts the last confirmed language back so the grown-up can choose again.
  async function changeLanguage(value: string) {
    const order = ++languageOrder.current
    confirmedLanguage.current ??= { value: i18n.language, order: 0 }
    setPendingLanguage(value)
    setLanguageStatus(null)
    const applied = loadLanguage(value)
    const result = await updateLanguage(value)
    if (result.ok && order > confirmedLanguage.current.order)
      confirmedLanguage.current = { value, order }
    if (order !== languageOrder.current) return // a newer choice decides what is shown
    if (result.ok) {
      setLanguageStatus('saved')
      await applied
      if (order === languageOrder.current) setPendingLanguage(null)
      return
    }
    const previous = confirmedLanguage.current.value
    await applied.catch(() => undefined) // so a slow load cannot override the restore
    await loadLanguage(previous)
    if (order !== languageOrder.current) return
    setPendingLanguage(null)
    setLanguageStatus('failed')
  }

  const canDeleteAccount = accountConfirm === DELETE_WORD

  async function confirmAccountDelete() {
    if (!canDeleteAccount) return
    const result = await deleteAccount()
    if (!result.ok) setAccountError(t('account.error'))
  }

  const quietLink =
    'inline-flex min-h-[var(--hit-min-parent)] items-center px-3 text-[length:var(--text-base)] text-[var(--color-text)] underline'

  return (
    <main
      data-testid="parent-area"
      className="mx-auto min-h-dvh max-w-[40rem] p-6 text-[var(--color-text)]"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[length:var(--text-2xl)] font-bold">
          {t('parentArea.title')}
        </h1>
        <div className="flex items-center gap-2">
          <Link to="/" className={quietLink}>
            {t('nav.backToChild')}
          </Link>
          <button
            data-testid="sign-out"
            type="button"
            onClick={() => void signOut()}
            className={quietLink}
          >
            {t('parentArea.signOut')}
          </button>
        </div>
      </header>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <ParentPanel title={t('parentArea.profiles')} className="md:col-span-2">
          {profiles === null ? (
            <p data-testid="profiles-loading">{t('parentArea.loading')}</p>
          ) : null}
          {listError ? (
            <p
              data-testid="profiles-error"
              role="alert"
              className="text-[var(--color-danger)]"
            >
              {listError}
            </p>
          ) : null}
          {profiles !== null && profiles.length === 0 && !listError ? (
            <p data-testid="profiles-empty">{t('parentArea.none')}</p>
          ) : null}
          <ul data-testid="profile-list" className="space-y-2">
            {profiles?.map((profile) => (
              <li
                key={profile.id}
                data-testid="profile-item"
                className="flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] px-3 py-2"
              >
                <span>
                  {profile.nickname} ({profile.age_range})
                </span>
                <button
                  data-testid="delete-profile"
                  type="button"
                  onClick={() => setPendingDelete(profile)}
                  className="inline-flex min-h-[var(--hit-min-parent)] items-center px-2 text-[length:var(--text-base)] text-[var(--color-danger)] underline"
                >
                  {t('parentArea.delete')}
                </button>
              </li>
            ))}
          </ul>

          {pendingDelete ? (
            <div
              data-testid="delete-confirm"
              className="mt-3 rounded-[var(--radius-sm)] border border-[var(--color-hairline)] p-3"
            >
              <p>
                {t('parentArea.confirmDelete')} “{pendingDelete.nickname}”
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  data-testid="confirm-delete"
                  variant="danger"
                  onClick={() => void confirmDelete()}
                >
                  {t('parentArea.confirm')}
                </Button>
                <Button
                  data-testid="cancel-delete"
                  variant="parent"
                  onClick={() => setPendingDelete(null)}
                >
                  {t('parentArea.cancel')}
                </Button>
              </div>
            </div>
          ) : null}

          {deleteError ? (
            <p
              data-testid="delete-error"
              role="alert"
              className="text-[var(--color-danger)]"
            >
              {deleteError}
            </p>
          ) : null}

          <form onSubmit={submit} className="mt-4 space-y-3">
            <h3 className="text-[length:var(--text-base)] font-semibold">
              {t('parentArea.addProfile')}
            </h3>
            <TextField
              data-testid="nickname-input"
              label={t('parentArea.nickname')}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              error={formError}
              errorTestId="profile-error"
            />
            <fieldset>
              <legend className="text-[length:var(--text-sm)] font-semibold">
                {t('parentArea.ageRange')}
              </legend>
              {AGE_RANGES.map((range) => (
                <label
                  key={range}
                  className="me-4 inline-flex min-h-[var(--hit-min-parent)] min-w-[var(--hit-min-parent)] items-center gap-2"
                >
                  <input
                    type="radio"
                    name="ageRange"
                    value={range}
                    data-testid={`age-${range}`}
                    checked={ageRange === range}
                    onChange={() => setAgeRange(range)}
                  />
                  {range.replace('-', '–')}
                </label>
              ))}
            </fieldset>
            <Button data-testid="create-profile" type="submit" variant="parent">
              {t('parentArea.create')}
            </Button>
          </form>
        </ParentPanel>

        <ParentPanel title={t('parentArea.language')}>
          <select
            data-testid="language-select"
            value={pendingLanguage ?? i18n.language}
            onChange={(e) => void changeLanguage(e.target.value)}
            className="min-h-[var(--hit-min-parent)] w-full rounded-[var(--radius-sm)] border border-[var(--color-slate)] bg-[var(--color-paper)] px-2 text-[length:var(--text-base)]"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} lang={l.code}>
                {l.native}
              </option>
            ))}
          </select>
          {languageStatus === 'failed' ? (
            <p
              data-testid="language-error"
              role="alert"
              className="mt-2 text-[var(--color-danger)]"
            >
              {t('parentArea.languageNotSaved')}
            </p>
          ) : null}
          {languageStatus === 'saved' ? (
            <p data-testid="language-saved" role="status" className="mt-2">
              {t('parentArea.languageSaved')}
            </p>
          ) : null}
        </ParentPanel>

        <ParentPanel title={t('parentArea.changePassword')}>
          <ChangePassword />
        </ParentPanel>

        <ParentPanel title={t('account.title')}>
          <p className="text-[length:var(--text-sm)]">
            {t('account.deletePrompt')}
          </p>
          <div className="mt-3">
            <TextField
              data-testid="delete-account-input"
              label={t('account.typeDelete')}
              placeholder={DELETE_WORD}
              value={accountConfirm}
              onChange={(e) => setAccountConfirm(e.target.value)}
              error={accountError}
              errorTestId="account-error"
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              data-testid="delete-account"
              variant="danger"
              disabled={!canDeleteAccount}
              onClick={() => void confirmAccountDelete()}
            >
              {t('account.deleteButton')}
            </Button>
            <Button
              data-testid="cancel-account-delete"
              variant="parent"
              onClick={() => setAccountConfirm('')}
            >
              {t('parentArea.cancel')}
            </Button>
          </div>
        </ParentPanel>
      </div>
    </main>
  )
}
