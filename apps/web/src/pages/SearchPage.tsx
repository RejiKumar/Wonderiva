import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSeo } from '../lib/seo'
import { useAppState } from '../state/AppState'
import { useContentList, useUiLang } from '../state/useCatalogue'
import { AsyncBoundary, CardGrid } from '../ui/Status'
import { FilterBar, NO_FILTERS, toQuery, type FilterState } from './Catalogue'
import { CONTENT_TYPES, type ContentType } from '../content/types'

const SUGGESTIONS = ['moon', 'நிலா', 'さくら', 'stars', 'ocean']

export default function SearchPage() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { prefs } = useAppState()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const [draft, setDraft] = useState(q)
  const [filters, setFilters] = useState<FilterState>(NO_FILTERS)
  const [type, setType] = useState<ContentType | ''>('')
  const types = type ? [type] : undefined
  const state = useContentList(
    { ...toQuery(types, filters, prefs.contentLang), q },
    `search|${q}|${type}`,
  )
  useSeo({ title: t('search.title'), path: '/search', ui, noindex: !!q })

  function submit(e: FormEvent) {
    e.preventDefault()
    setParams(draft.trim() ? { q: draft.trim() } : {})
  }
  return (
    <div style={{ paddingBlock: '1.5rem' }}>
      <h1 className="wv-h2" style={{ fontSize: 'var(--text-2xl)' }}>
        {t('search.title')}
      </h1>
      <p className="wv-lead">{t('search.hint')}</p>
      <form
        onSubmit={submit}
        role="search"
        className="wv-controls"
        style={{ justifyContent: 'flex-start', marginBlock: '1rem' }}
      >
        <input
          className="wv-input"
          type="search"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t('search.placeholder')}
          aria-label={t('search.title')}
          style={{ flex: '1 1 16rem' }}
          data-testid="search-input"
        />
        <button className="wv-btn" type="submit">
          {t('search.go')}
        </button>
      </form>
      <p className="wv-chips" aria-label={t('search.try')}>
        <span>{t('search.try')}:</span>
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            className="wv-chip"
            onClick={() => {
              setDraft(s)
              setParams({ q: s })
            }}
          >
            {s}
          </button>
        ))}
      </p>
      <label className="wv-field" style={{ maxWidth: '14rem' }}>
        {t('filters.category')}
        <select
          className="wv-select"
          value={type}
          onChange={(e) => setType(e.target.value as ContentType | '')}
          data-testid="search-type"
        >
          <option value="">{t('filters.allCategories')}</option>
          {CONTENT_TYPES.filter((c) => c !== 'video').map((c) => (
            <option key={c} value={c}>
              {t(`type.${c}`)}
            </option>
          ))}
        </select>
      </label>
      <FilterBar
        types={types}
        value={filters}
        onChange={setFilters}
        showCategory={false}
      />
      <p role="status" aria-live="polite" className="wv-lead">
        {q && state.data
          ? t('search.resultsFor', { q }) +
            ' — ' +
            t('filters.results', { count: state.data.length })
          : ''}
      </p>
      <AsyncBoundary
        state={state}
        empty={
          <span data-testid="search-empty">{t('search.empty', { q })}</span>
        }
      >
        {(items) => <CardGrid items={items} />}
      </AsyncBoundary>
    </div>
  )
}
