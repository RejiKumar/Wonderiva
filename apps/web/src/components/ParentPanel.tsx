import type { ReactNode } from 'react'

export interface ParentPanelProps {
  /** Already-translated section heading (callers pass `t(...)`). */
  title: string
  children: ReactNode
  className?: string
}

export default function ParentPanel({
  title,
  children,
  className = '',
}: ParentPanelProps) {
  return (
    <section
      className={`rounded-[var(--radius-md)] border border-[var(--color-hairline)] bg-[var(--color-paper)] p-4 shadow-[var(--shadow-2)] ${className}`}
    >
      <h2 className="text-[length:var(--text-lg)] font-semibold">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  )
}
