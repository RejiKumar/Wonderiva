import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

/** Localized arithmetic gate for grown-ups (SEC-7). Question numbers are random per mount. */
export function ParentGate({ onPass }: { onPass: () => void }) {
  const { t } = useTranslation()
  const [[a, b]] = useState(
    () =>
      [
        3 + Math.floor(Math.random() * 6),
        4 + Math.floor(Math.random() * 6),
      ] as const,
  )
  const [value, setValue] = useState('')
  const [wrong, setWrong] = useState(false)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (Number(value.trim()) === a + b) onPass()
    else {
      setWrong(true)
      setValue('')
    }
  }
  return (
    <form
      onSubmit={submit}
      className="wv-panel"
      data-testid="parent-gate"
      style={{ maxWidth: '26rem' }}
    >
      <h2>{t('parents.gateTitle')}</h2>
      <label className="wv-field">
        <span>{t('parents.gateQuestion', { a, b })}</span>
        <input
          className="wv-input"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label={t('parents.gateAnswer')}
          aria-invalid={wrong}
          required
        />
      </label>
      {wrong ? (
        <p role="alert" className="wv-status--error">
          {t('parents.gateWrong')}
        </p>
      ) : null}
      <p>
        <button className="wv-btn wv-btn--small" type="submit">
          {t('parents.gateSubmit')}
        </button>
      </p>
    </form>
  )
}

/** External links never navigate directly: a grown-up check + confirm dialog comes first (SEC-3). */
export function ExternalLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [passed, setPassed] = useState(false)
  const safe = /^https?:\/\//i.test(href)
  if (!safe) return <>{children}</>
  return (
    <>
      <button
        className="wv-btn wv-btn--ghost wv-btn--small"
        onClick={() => {
          setPassed(false)
          dialog.current?.showModal()
        }}
      >
        {children}
      </button>
      <dialog ref={dialog} className="wv-dialog" aria-labelledby="ext-title">
        <h2 id="ext-title">{t('external.title')}</h2>
        <p>{t('external.body')}</p>
        {passed ? (
          <p>
            <a
              className="wv-btn wv-btn--small"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t('external.open')}
            </a>
          </p>
        ) : (
          <ParentGate onPass={() => setPassed(true)} />
        )}
        <p>
          <button
            className="wv-btn wv-btn--ghost wv-btn--small"
            onClick={() => dialog.current?.close()}
          >
            {t('external.cancel')}
          </button>
        </p>
      </dialog>
    </>
  )
}
