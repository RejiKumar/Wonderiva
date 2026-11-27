import { useTranslation } from 'react-i18next'
import { languageInfo } from '../i18n/languages'
import { useLanguageState } from '../i18n/useLanguageState'
import Button from './Button'

const SLOT = '{language}'

/**
 * Shown while the latest requested language could not be loaded (D1). Worded in the language in use;
 * "Try again" needs no reload, "Reload page" also picks up a replaced deployment. Place it after the page
 * content: it stays at the bottom of the window wherever the reader is, below no sticky header.
 */
export default function LanguageNotice({
  tone,
  onRetry,
}: {
  tone: 'child' | 'parent'
  onRetry: (language: string) => void
}) {
  const { t } = useTranslation()
  const { requested, status } = useLanguageState()
  if (status !== 'failed') return null

  const [before, after = ''] = t('common.languageFailed', {
    language: SLOT,
  }).split(SLOT)
  const actions = [
    {
      id: 'language-retry',
      label: t('common.retry'),
      run: () => onRetry(requested),
    },
    {
      id: 'language-reload',
      label: t('common.reload'),
      run: () => window.location.reload(),
    },
  ]

  return (
    <div
      role="alert"
      data-testid="language-load-error"
      className={
        tone === 'child'
          ? 'wv-note sticky bottom-0 z-30 [overflow-wrap:anywhere]'
          : 'sticky bottom-0 z-30 border-t border-[var(--color-hairline)] bg-[var(--color-paper)] px-6 py-3 text-[var(--color-danger)] [overflow-wrap:anywhere]'
      }
    >
      <p>
        {before}
        <bdi lang={requested}>{languageInfo(requested).native}</bdi>
        {after}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {actions.map((action) =>
          tone === 'child' ? (
            <button
              key={action.id}
              type="button"
              data-testid={action.id}
              className="wv-btn wv-btn--ghost wv-btn--small"
              onClick={action.run}
            >
              {action.label}
            </button>
          ) : (
            <Button
              key={action.id}
              data-testid={action.id}
              onClick={action.run}
            >
              {action.label}
            </Button>
          ),
        )}
      </div>
    </div>
  )
}
