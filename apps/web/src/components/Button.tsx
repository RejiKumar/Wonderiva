import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'child' | 'parent' | 'danger'
export type ButtonSize = 'child' | 'parent'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  children: ReactNode
}

const variantClasses: Record<ButtonVariant, string> = {
  child:
    'bg-[var(--color-soil)] text-[var(--color-on-dark)] rounded-[var(--radius-round)]',
  parent:
    'bg-[var(--color-slate)] text-[var(--color-on-dark)] rounded-[var(--radius-sm)]',
  danger:
    'bg-[var(--color-danger)] text-[var(--color-on-dark)] rounded-[var(--radius-sm)]',
}

const sizeClasses: Record<ButtonSize, string> = {
  child:
    'min-h-[var(--hit-min-child)] min-w-[var(--hit-min-child)] px-6 text-[length:var(--text-lg)]',
  parent:
    'min-h-[var(--hit-min-parent)] min-w-[var(--hit-min-parent)] px-4 py-2 leading-snug text-[length:var(--text-base)]',
}

export default function Button({
  variant = 'parent',
  size = 'parent',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      data-variant={variant}
      data-size={size}
      className={`inline-flex items-center justify-center font-semibold transition-colors ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  )
}
