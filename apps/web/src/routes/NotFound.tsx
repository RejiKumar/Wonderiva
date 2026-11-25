import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function NotFound() {
  const { t } = useTranslation()
  return (
    <main
      data-testid="not-found"
      className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-2 p-6 text-center text-[var(--color-text)]"
    >
      <h1 className="text-[length:var(--text-2xl)] font-bold">
        {t('notFound.title')}
      </h1>
      <p className="text-[length:var(--text-base)]">{t('notFound.message')}</p>
      <Link
        to="/"
        className="mt-2 inline-flex min-h-[var(--hit-min-parent)] min-w-[var(--hit-min-parent)] items-center justify-center px-3 text-[length:var(--text-base)] underline"
      >
        {t('nav.backToChild')}
      </Link>
    </main>
  )
}
