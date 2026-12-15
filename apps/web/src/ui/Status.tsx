import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ContentItem } from '../content/types'
import type { AsyncState } from '../state/useAsync'
import ContentCard from './ContentCard'

/** Explicit loading / error / empty / data states (spec: correct loading, empty and error states). */
export function AsyncBoundary<T>({
  state,
  empty,
  children,
  isEmpty = (d: T) => Array.isArray(d) && d.length === 0,
}: {
  state: AsyncState<T>
  empty?: ReactNode
  children: (data: NonNullable<T>) => ReactNode
  isEmpty?: (d: T) => boolean
}) {
  const { t } = useTranslation()
  if (state.loading)
    return (
      <p className="wv-status" role="status" data-testid="loading">
        {t('common.loading')}
      </p>
    )
  if (state.error)
    return (
      <div
        className="wv-status wv-status--error"
        role="alert"
        data-testid="error"
      >
        <p>{t('common.error')}</p>
        <button className="wv-btn wv-btn--small" onClick={state.reload}>
          {t('common.retry')}
        </button>
      </div>
    )
  if (state.data === null || isEmpty(state.data))
    // A given `empty` is a block of its own (the not-found page has a heading, a paragraph and a link): it may not
    // sit inside a <p>.
    return empty ? (
      <div className="wv-status" data-testid="empty">
        {empty}
      </div>
    ) : (
      <p className="wv-status" data-testid="empty">
        {t('common.empty')}
      </p>
    )
  return <>{children(state.data as NonNullable<T>)}</>
}

export function CardGrid({ items }: { items: ContentItem[] }) {
  return (
    <div className="wv-grid">
      {items.map((i) => (
        <ContentCard key={i.id} item={i} />
      ))}
    </div>
  )
}
