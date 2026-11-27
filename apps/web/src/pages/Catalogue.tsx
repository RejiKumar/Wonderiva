import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Category, ContentQuery, Country } from '../content/types'
import { LANGUAGES } from '../i18n/languages'
import { AGE_BANDS, bandById } from '../lib/ageBands'
import { useSeo } from '../lib/seo'
import { countryName, sectionForPath } from '../lib/sections'
import { useAppState } from '../state/AppState'
import { useData } from '../state/DataContext'
import { useAsync } from '../state/useAsync'
import { useContentList, useUiLang } from '../state/useCatalogue'
import { AsyncBoundary, CardGrid } from '../ui/Status'
import NotFoundPage from './NotFoundPage'

export interface FilterState {
  category: string
  age: string
  country: string
  sort: 'newest' | 'featured' | 'shortest'
}
export const NO_FILTERS: FilterState = {
  category: '',
  age: '',
  country: '',
  sort: 'newest',
}

/** Shared filter bar: content language (persisted preference), category, age, country, sort. */
export function FilterBar({
  types,
  value,
  onChange,
  showCategory = true,
}: {
  types: ContentQuery['types']
  value: FilterState
  onChange: (v: FilterState) => void
  showCategory?: boolean
}) {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { repo } = useData()
  const { prefs, setPrefs } = useAppState()
  const langs = useAsync<string[]>(
    async () => (repo ? repo.contentLanguages(types) : []),
    `cl|${types?.join(',')}|${repo ? 1 : 0}`,
  )
  const cats = useAsync<Category[]>(
    async () => (repo && types?.length === 1 ? repo.categories(types[0]) : []),
    `cats|${types?.join(',')}|${repo ? 1 : 0}`,
  )
  const countries = useAsync<Country[]>(
    async () => (repo ? repo.countries() : []),
    `co|${repo ? 1 : 0}`,
  )
  const set = (patch: Partial<FilterState>) => onChange({ ...value, ...patch })
  const dirty = !!(
    value.category ||
    value.age ||
    value.country ||
    value.sort !== 'newest' ||
    prefs.contentLang
  )

  return (
    <form
      className="wv-filters"
      role="search"
      aria-label={t('filters.category')}
      onSubmit={(e) => e.preventDefault()}
      data-testid="filters"
    >
      <label className="wv-field">
        {t('filters.contentLanguage')}
        <select
          className="wv-select"
          data-testid="filter-content-language"
          value={prefs.contentLang ?? ''}
          onChange={(e) => setPrefs({ contentLang: e.target.value || null })}
        >
          <option value="">{t('filters.anyLanguage')}</option>
          {LANGUAGES.filter((l) => langs.data?.includes(l.code)).map((l) => (
            <option key={l.code} value={l.code} lang={l.code}>
              {l.native}
            </option>
          ))}
        </select>
      </label>
      {showCategory && cats.data?.length ? (
        <label className="wv-field">
          {t('filters.category')}
          <select
            className="wv-select"
            data-testid="filter-category"
            value={value.category}
            onChange={(e) => set({ category: e.target.value })}
          >
            <option value="">{t('filters.allCategories')}</option>
            {cats.data.map((c) => (
              <option key={c.slug} value={c.slug}>
                {t(`cat.${c.slug}`, { defaultValue: c.name })}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="wv-field">
        {t('filters.age')}
        <select
          className="wv-select"
          data-testid="filter-age"
          value={value.age}
          onChange={(e) => set({ age: e.target.value })}
        >
          <option value="">{t('filters.anyAge')}</option>
          {AGE_BANDS.map((b) => (
            <option key={b.id} value={b.id}>
              {t('common.ages', { min: b.min, max: b.max })}
            </option>
          ))}
        </select>
      </label>
      <label className="wv-field">
        {t('filters.country')}
        <select
          className="wv-select"
          data-testid="filter-country"
          value={value.country}
          onChange={(e) => set({ country: e.target.value })}
        >
          <option value="">{t('filters.allCountries')}</option>
          {(countries.data ?? []).map((c) => (
            <option key={c.code} value={c.code}>
              {countryName(c.code, ui, c.name)}
            </option>
          ))}
        </select>
      </label>
      <label className="wv-field">
        {t('filters.sort')}
        <select
          className="wv-select"
          data-testid="filter-sort"
          value={value.sort}
          onChange={(e) => set({ sort: e.target.value as FilterState['sort'] })}
        >
          <option value="newest">{t('filters.newest')}</option>
          <option value="featured">{t('filters.featured')}</option>
          <option value="shortest">{t('filters.shortest')}</option>
        </select>
      </label>
      {dirty ? (
        <button
          type="button"
          className="wv-btn wv-btn--ghost wv-btn--small"
          onClick={() => {
            onChange(NO_FILTERS)
            setPrefs({ contentLang: null })
          }}
        >
          {t('filters.clear')}
        </button>
      ) : null}
    </form>
  )
}

export function toQuery(
  types: ContentQuery['types'],
  f: FilterState,
  contentLang: string | null,
): ContentQuery {
  return {
    types,
    category: f.category || null,
    ageMin: bandById(f.age)?.min ?? null,
    ageMax: bandById(f.age)?.max ?? null,
    country: f.country || null,
    sort: f.sort,
    contentLang,
    limit: 60,
  }
}

export default function Catalogue({ sectionPath }: { sectionPath?: string }) {
  const { t } = useTranslation()
  const ui = useUiLang()
  const params = useParams()
  const section = sectionPath ?? params.section
  const def = sectionForPath(section)
  const { prefs } = useAppState()
  const [filters, setFilters] = useState<FilterState>(NO_FILTERS)
  const types = def ? [def.type] : undefined
  const state = useContentList(
    toQuery(types, filters, prefs.contentLang),
    `cat|${section}`,
  )
  const title = def ? t(`section.${def.type}.title`) : ''
  useSeo({
    title,
    description: def ? t(`section.${def.type}.lead`) : '',
    path: `/${section}`,
    ui,
    noindex: !def, // unknown section is a soft 404: never indexable
  })
  if (!def) return <NotFoundPage />
  return (
    <div style={{ paddingBlock: '1.5rem' }}>
      <h1 className="wv-h2" style={{ fontSize: 'var(--text-2xl)' }}>
        {title}
      </h1>
      <p className="wv-lead">{t(`section.${def.type}.lead`)}</p>
      <FilterBar types={types} value={filters} onChange={setFilters} />
      <p
        role="status"
        aria-live="polite"
        className="wv-lead"
        data-testid="result-count"
      >
        {state.data ? t('filters.results', { count: state.data.length }) : ''}
      </p>
      <AsyncBoundary state={state}>
        {(items) => <CardGrid items={items} />}
      </AsyncBoundary>
    </div>
  )
}
