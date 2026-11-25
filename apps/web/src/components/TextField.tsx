import { useId, type InputHTMLAttributes } from 'react'

export interface TextFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'children'
> {
  /** Already-translated label text (callers pass `t(...)`). Always visible. */
  label: string
  /** Already-translated error message, or null. */
  error?: string | null
  /** Test hook for the error slot so consumer testids survive. */
  errorTestId?: string
}

export default function TextField({
  label,
  error = null,
  errorTestId,
  id,
  type = 'text',
  className = '',
  ...rest
}: TextFieldProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const errorId = `${inputId}-error`

  return (
    <div className={`block ${className}`}>
      <label htmlFor={inputId} className="block">
        <span className="text-[length:var(--text-sm)] font-semibold">
          {label}
        </span>
      </label>
      <input
        id={inputId}
        type={type}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="mt-1 min-h-[var(--hit-min-parent)] w-full rounded-[var(--radius-sm)] border border-[var(--color-slate)] bg-[var(--color-paper)] px-3 text-[length:var(--text-base)]"
        {...rest}
      />
      {error ? (
        <p
          id={errorId}
          data-testid={errorTestId}
          role="alert"
          className="mt-1 text-[length:var(--text-sm)] font-semibold text-[var(--color-danger)]"
        >
          {error}
        </p>
      ) : null}
    </div>
  )
}
