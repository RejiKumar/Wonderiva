import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Country } from '../content/types'
import { useSeo } from '../lib/seo'
import { countryName, flagEmoji } from '../lib/sections'
import { useData } from '../state/DataContext'
import { useAsync } from '../state/useAsync'
import { useContentList, useUiLang } from '../state/useCatalogue'
import { AsyncBoundary, CardGrid } from '../ui/Status'
import Catalogue from './Catalogue'

export default function Explore() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { repo } = useData()
  const state = useAsync<Country[]>(
    async () => (repo ? repo.countries() : []),
    `countries|${repo ? 1 : 0}`,
  )
  return (
    <>
      <section
        className="wv-section"
        style={{ paddingBlockStart: '1.5rem' }}
        aria-labelledby="countries-h"
      >
        <h2 id="countries-h" className="wv-h2">
          {t('explore.countries')}
        </h2>
        <p className="wv-lead">{t('explore.countriesLead')}</p>
        <AsyncBoundary state={state}>
          {(list) => (
            <div className="wv-tiles" style={{ marginBlockStart: '1rem' }}>
              {list.map((c) => (
                <Link
                  key={c.code}
                  className="wv-tile"
                  to={`/${ui}/explore/country/${c.code}`}
                  data-testid={`country-${c.code}`}
                >
                  <span className="wv-tile__flag" aria-hidden="true">
                    {flagEmoji(c.code)}
                  </span>
                  <span>{countryName(c.code, ui, c.name)}</span>
                </Link>
              ))}
            </div>
          )}
        </AsyncBoundary>
      </section>
      <Catalogue sectionPath="explore" />
    </>
  )
}

export function CountryPage() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { code = '' } = useParams()
  const upper = code.toUpperCase()
  const name = countryName(upper, ui, upper)
  const state = useContentList(
    { country: upper, limit: 60 },
    `country|${upper}`,
  )
  useSeo({
    title: t('explore.fromCountry', { country: name }),
    path: `/explore/country/${upper}`,
    ui,
  })
  return (
    <div style={{ paddingBlock: '1.5rem' }}>
      <Link className="wv-crumb" to={`/${ui}/explore`}>
        ← {t('nav.explore')}
      </Link>
      <h1 className="wv-h2" style={{ fontSize: 'var(--text-2xl)' }}>
        <span aria-hidden="true">{flagEmoji(upper)}</span>{' '}
        {t('explore.fromCountry', { country: name })}
      </h1>
      <AsyncBoundary state={state} empty={t('explore.none')}>
        {(items) => <CardGrid items={items} />}
      </AsyncBoundary>
    </div>
  )
}
