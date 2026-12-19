import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { availableLanguages } from '../content/localize'
import { LANGUAGES, languageInfo } from '../i18n/languages'
import { useSeo } from '../lib/seo'
import { countryName, flagEmoji, sectionForPath } from '../lib/sections'
import { useAppState } from '../state/AppState'
import { useAccess } from '../state/subscription'
import { useData } from '../state/DataContext'
import { useAsync } from '../state/useAsync'
import { useLocalize, useUiLang } from '../state/useCatalogue'
import { AsyncBoundary, CardGrid } from '../ui/Status'
import { ActivityView, FactsView, GameView, SongView, StoryView } from './views'
import NotFoundPage from './NotFoundPage'

export default function Detail() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { section, slug = '' } = useParams()
  const def = sectionForPath(section)
  const { repo } = useData()
  const { setPrefs } = useAppState()
  const localize = useLocalize()
  const { locked } = useAccess()
  const state = useAsync(
    async () => (repo ? repo.get(slug) : null),
    `item|${slug}|${repo ? 1 : 0}`,
  )
  const related = useAsync(
    async () => (repo && state.data ? repo.related(state.data, 4) : []),
    `rel|${state.data?.id}`,
  )

  const item = state.data
  const loc = item ? localize(item) : null
  useSeo({
    title: loc?.title ?? t('detail.notFound'),
    description: loc?.description,
    path: `/${section}/${slug}`,
    ui,
    noindex: !item,
    jsonLd:
      item && loc
        ? {
            '@context': 'https://schema.org',
            '@type':
              item.contentType === 'song'
                ? 'MusicRecording'
                : item.contentType === 'story'
                  ? 'CreativeWork'
                  : 'LearningResource',
            name: loc.title,
            description: loc.description,
            inLanguage: loc.language,
            typicalAgeRange: `${item.ageMin}-${item.ageMax}`,
          }
        : undefined,
  })

  return (
    <AsyncBoundary
      state={state}
      isEmpty={(d) => !d || (!!def && d.contentType !== def.type)}
      empty={<NotFoundPage />}
    >
      {(it) => {
        const l = localize(it)
        const langs = availableLanguages(it)
        return (
          <article
            className="wv-detail"
            data-testid="detail"
            data-slug={it.slug}
          >
            <div className="wv-detail__head">
              <Link className="wv-crumb" to={`/${ui}/${section}`}>
                ← {def ? t(`section.${def.type}.title`) : t('common.back')}
              </Link>
              <h1 lang={l.language} dir={languageInfo(l.language).dir}>
                {l.title}
              </h1>
              <p
                className="wv-lead"
                lang={l.language}
                dir={languageInfo(l.language).dir}
              >
                {l.description}
              </p>
              <div className="wv-chips">
                <span className="wv-chip">{t(`type.${it.contentType}`)}</span>
                <span className="wv-chip">
                  {t('common.ages', { min: it.ageMin, max: it.ageMax })}
                </span>
                {it.durationSec ? (
                  <span className="wv-chip">
                    {t('common.minutes', {
                      count: Math.max(1, Math.round(it.durationSec / 60)),
                    })}
                  </span>
                ) : null}
                {it.countryCode ? (
                  <Link
                    className="wv-chip"
                    to={`/${ui}/explore/country/${it.countryCode}`}
                  >
                    {t('detail.origin')}: {flagEmoji(it.countryCode)}{' '}
                    {countryName(it.countryCode, ui, it.countryCode)}
                  </Link>
                ) : null}
                {it.categorySlug ? (
                  <span className="wv-chip">
                    {t(`cat.${it.categorySlug}`, {
                      defaultValue: it.categorySlug,
                    })}
                  </span>
                ) : null}
                {it.isSample ? (
                  <span className="wv-chip wv-chip--sample">
                    {t('common.sample')}
                  </span>
                ) : null}
              </div>
              {l.isFallback ? (
                <p
                  className="wv-note"
                  data-testid="fallback-note"
                  role="status"
                >
                  {t('common.fallback', {
                    lang:
                      LANGUAGES.find((x) => x.code === l.language)?.native ??
                      l.language,
                  })}
                </p>
              ) : null}
              <div
                className="wv-chips"
                style={{ marginBlockStart: '0.6rem' }}
                role="group"
                aria-label={t('detail.availableIn')}
              >
                <span>{t('detail.availableIn')}:</span>
                {langs.map((code) => {
                  const info = LANGUAGES.find((x) => x.code === code)
                  return (
                    <button
                      key={code}
                      className="wv-btn wv-btn--ghost wv-btn--small"
                      aria-pressed={l.language === code}
                      lang={code}
                      data-testid={`lang-${code}`}
                      onClick={() => setPrefs({ contentLang: code })}
                    >
                      {info?.native ?? code}
                    </button>
                  )
                })}
              </div>
            </div>
            {locked(it) ? (
              <section
                className="wv-panel wv-locked"
                data-testid="locked"
                aria-labelledby="locked-h"
              >
                <h2 id="locked-h">
                  <span aria-hidden="true">🔒</span> {t('plus.lockedTitle')}
                </h2>
                <p>{t('plus.lockedAsk')}</p>
                <Link
                  className="wv-btn wv-btn--ghost"
                  to={`/${ui}/parents`}
                  data-testid="locked-grownups"
                >
                  {t('plus.lockedLink')}
                </Link>
              </section>
            ) : null}
            {!locked(it) && it.contentType === 'story' ? (
              <StoryView item={it} loc={l} />
            ) : null}
            {!locked(it) && it.contentType === 'song' ? (
              <SongView item={it} loc={l} />
            ) : null}
            {!locked(it) && it.contentType === 'game' ? (
              <GameView item={it} loc={l} />
            ) : null}
            {!locked(it) &&
            (it.contentType === 'discovery' || it.contentType === 'memory') ? (
              <FactsView item={it} loc={l} />
            ) : null}
            {!locked(it) && it.contentType === 'activity' ? (
              <ActivityView item={it} loc={l} />
            ) : null}
            {related.data?.length ? (
              <section aria-labelledby="related-h">
                <h2 id="related-h" className="wv-h2">
                  {t('detail.related')}
                </h2>
                <CardGrid items={related.data} />
              </section>
            ) : null}
          </article>
        )
      }}
    </AsyncBoundary>
  )
}
