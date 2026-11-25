import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { ContentQuery, ContentType, Country } from '../content/types'
import { useSeo } from '../lib/seo'
import { SECTIONS, countryName, flagEmoji } from '../lib/sections'
import { useData } from '../state/DataContext'
import { useAsync } from '../state/useAsync'
import { useContentList, useUiLang } from '../state/useCatalogue'
import ContentCard from '../ui/ContentCard'
import { AsyncBoundary } from '../ui/Status'

function Rail({
  title,
  to,
  query,
  id,
}: {
  title: string
  to?: string
  query: ContentQuery
  id: string
}) {
  const { t } = useTranslation()
  const state = useContentList(query, id)
  return (
    <section
      className="wv-section"
      aria-labelledby={`h-${id}`}
      data-testid={`home-${id}`}
    >
      <div className="wv-section__head">
        <h2 id={`h-${id}`}>{title}</h2>
        {to ? <Link to={to}>{t('common.viewAll')}</Link> : null}
      </div>
      <AsyncBoundary state={state}>
        {(items) => (
          <div className="wv-rail">
            {items.map((i) => (
              <ContentCard key={i.id} item={i} />
            ))}
          </div>
        )}
      </AsyncBoundary>
    </section>
  )
}

function Countries() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { repo } = useData()
  const state = useAsync<Country[]>(
    async () => (repo ? repo.countries() : []),
    `countries|${repo ? 1 : 0}`,
  )
  return (
    <section
      className="wv-section"
      aria-labelledby="h-world"
      data-testid="home-world"
    >
      <div className="wv-section__head">
        <h2 id="h-world">{t('home.world')}</h2>
        <Link to={`/${ui}/explore`}>{t('common.viewAll')}</Link>
      </div>
      <AsyncBoundary state={state}>
        {(list) => (
          <div className="wv-tiles">
            {list.map((c) => (
              <Link
                key={c.code}
                className="wv-tile"
                to={`/${ui}/explore/country/${c.code}`}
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
  )
}

const rails: {
  id: string
  titleKey: string
  types: ContentType[]
  to: string
  featured?: boolean
}[] = [
  {
    id: 'stories',
    titleKey: 'home.featuredStories',
    types: ['story'],
    to: 'stories',
    featured: true,
  },
  { id: 'songs', titleKey: 'home.songs', types: ['song'], to: 'songs' },
  { id: 'games', titleKey: 'home.games', types: ['game'], to: 'games' },
]

export default function Home() {
  const { t } = useTranslation()
  const ui = useUiLang()
  useSeo({
    title: t('app.tagline'),
    description: t('home.heroText'),
    path: '',
    ui,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'WONDERIVA',
      url: `${window.location.origin}/${ui}`,
      inLanguage: ui,
    },
  })
  return (
    <>
      <section
        className="wv-hero"
        aria-labelledby="hero-title"
        data-testid="hero"
      >
        <div className="wv-hero__stars" aria-hidden="true" />
        <div className="wv-hero__orbit" aria-hidden="true">
          <span>🌙</span>
          <span>🦊</span>
          <span>🎵</span>
          <span>🌍</span>
        </div>
        <h1 id="hero-title">{t('home.heroTitle')}</h1>
        <p>{t('home.heroText')}</p>
        <p>
          <Link className="wv-btn" to={`/${ui}/stories`}>
            {t('home.heroCta')}
          </Link>
        </p>
      </section>

      {rails.map((r) => (
        <Rail
          key={r.id}
          id={r.id}
          title={t(r.titleKey)}
          to={`/${ui}/${r.to}`}
          query={{
            types: r.types,
            featuredOnly: r.featured,
            sort: r.featured ? 'featured' : 'newest',
            limit: 8,
          }}
        />
      ))}
      <Countries />
      <Rail
        id="cultures"
        title={t('home.cultures')}
        to={`/${ui}/explore`}
        query={{ types: ['discovery'], category: 'festivals', limit: 8 }}
      />
      <Rail
        id="memories"
        title={t('home.memories')}
        to={`/${ui}/memories`}
        query={{ types: ['memory'], limit: 8 }}
      />
      <Rail
        id="create"
        title={t('home.create')}
        to={`/${ui}/create`}
        query={{ types: ['activity'], limit: 8 }}
      />
      <Rail
        id="recommended"
        title={t('home.recommended')}
        query={{ sort: 'featured', limit: 8 }}
      />
      <Rail
        id="recent"
        title={t('home.recent')}
        query={{ sort: 'newest', limit: 8 }}
      />
      <section className="wv-section" aria-label={t('nav.explore')}>
        <div className="wv-tiles">
          {SECTIONS.map((s) => (
            <Link key={s.path} className="wv-tile" to={`/${ui}/${s.path}`}>
              {t(`nav.${s.nav}`)}
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
