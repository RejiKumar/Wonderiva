import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { languageInfo } from '../i18n/languages'
import { useLanguageState } from '../i18n/useLanguageState'
import Button from './Button'
import { useFocusKeptClear } from './useFocusKeptClear'

const SLOT = '{language}'

/** Where focus goes once the notice and its button are gone: the language selector, else the page content. */
function focusLanguageControl() {
  // asked for separately: a combined selector would answer with whichever comes first on the page
  const target =
    document.querySelector<HTMLElement>('[data-language-control]') ??
    document.querySelector<HTMLElement>('main')
  if (!target) return
  if (target.tagName === 'MAIN') target.tabIndex = -1
  target.focus()
}

/**
 * Shown while the latest requested language could not be loaded (D1). Worded in the language in use;
 * "Try again" needs no reload, "Reload page" also picks up a replaced deployment. Place it after the page
 * content: it stays at the bottom of the window wherever the reader is, below no sticky header, and moves out of
 * the way of whatever has focus (WCAG 2.4.11).
 * It stays while "Try again" is trying, so that the button keeps keyboard focus.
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
  /** The language "Try again" was pressed for, while that attempt lasts. */
  const [retried, setRetried] = useState<string | null>(null)
  const retrying = status === 'loading' && retried === requested
  const visible = status === 'failed' || retrying
  const returnFocus = useRef(false)
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  useFocusKeptClear(box)
  if (retried !== null && !visible) setRetried(null)

  useEffect(() => {
    if (visible || !returnFocus.current) return
    returnFocus.current = false
    // Only if focus went away with the button: a reader who has moved on is left alone.
    if (document.activeElement === document.body) focusLanguageControl()
  }, [visible])

  function press(id: string) {
    if (id === 'language-reload') return window.location.reload()
    if (retrying) return
    returnFocus.current = true
    setRetried(requested)
    onRetry(requested)
  }

  if (!visible) return null

  const [before, after = ''] = t('common.languageFailed', {
    language: SLOT,
  }).split(SLOT)
  const actions = [
    // not `disabled` while trying, which would take focus away
    { id: 'language-retry', label: t('common.retry'), busy: retrying },
    { id: 'language-reload', label: t('common.reload'), busy: undefined },
  ]

  return (
    <div
      ref={setBox}
      role="alert"
      data-testid="language-load-error"
      className={
        tone === 'child'
          ? 'wv-failure wv-note sticky bottom-0 z-30 [overflow-wrap:anywhere]'
          : 'wv-failure sticky bottom-0 z-30 border-t border-[var(--color-hairline)] bg-[var(--color-paper)] px-6 py-3 text-[var(--color-danger)] [overflow-wrap:anywhere]'
      }
    >
      <p>
        {retrying ? (
          t('common.loading')
        ) : (
          <>
            {before}
            <bdi lang={requested}>{languageInfo(requested).native}</bdi>
            {after}
          </>
        )}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {actions.map((action) =>
          tone === 'child' ? (
            <button
              key={action.id}
              type="button"
              data-testid={action.id}
              className="wv-btn wv-btn--ghost wv-btn--small"
              aria-disabled={action.busy}
              onClick={() => press(action.id)}
            >
              {action.label}
            </button>
          ) : (
            <Button
              key={action.id}
              data-testid={action.id}
              aria-disabled={action.busy}
              onClick={() => press(action.id)}
            >
              {action.label}
            </Button>
          ),
        )}
      </div>
    </div>
  )
}
