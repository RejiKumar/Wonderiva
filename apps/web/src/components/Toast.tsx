import { useEffect } from 'react'
import { uiConfig } from '../config/ui.config'

export interface ToastProps {
  /** Already-translated message (callers pass `t(...)`). */
  message: string
  /** Scene object id the note belongs to; set ⇒ anchored bubble, unset ⇒ bottom strip. */
  anchor?: string
  /** Defaults to uiConfig.noteDurationMs (config, never a literal). */
  durationMs?: number
  onDismiss?: () => void
}

export default function Toast({
  message,
  anchor,
  durationMs = uiConfig.noteDurationMs,
  onDismiss,
}: ToastProps) {
  useEffect(() => {
    if (!onDismiss) return
    const timer = setTimeout(onDismiss, durationMs)
    return () => clearTimeout(timer)
  }, [message, durationMs, onDismiss])

  const anchored = anchor !== undefined

  return (
    <div
      role="status"
      aria-live="polite"
      data-anchor={anchor}
      className={
        anchored
          ? 'inline-block w-fit max-w-[85%] rounded-[var(--radius-organic)] bg-[var(--color-on-dark)] px-4 py-2 text-[length:var(--text-base)] text-[var(--color-text-warm)] shadow-[var(--shadow-1)]'
          : 'rounded-[var(--radius-sm)] bg-[var(--color-slate)] px-4 py-3 text-[length:var(--text-base)] text-[var(--color-on-dark)] shadow-[var(--shadow-1)]'
      }
    >
      {message}
    </div>
  )
}
