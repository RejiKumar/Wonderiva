import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { ContentItem } from '../content/types'
import { languageInfo } from '../i18n/languages'
import { itemPath } from '../lib/sections'
import { useAccess } from '../state/subscription'
import { useLocalize, useUiLang } from '../state/useCatalogue'

export default function ContentCard({ item }: { item: ContentItem }) {
  const { t } = useTranslation()
  const ui = useUiLang()
  const loc = useLocalize()(item)
  const dir = languageInfo(loc.language).dir
  const { mode, locked } = useAccess()
  const shut = locked(item)
  const plus = mode === 'test' && item.access === 'premium'
  return (
    <Link
      to={itemPath(ui, item.contentType, item.slug)}
      className={shut ? 'wv-card wv-card--locked' : 'wv-card'}
      data-testid="content-card"
      data-slug={item.slug}
    >
      {item.thumbnailUrl ? (
        <img
          className="wv-card__img"
          src={item.thumbnailUrl}
          alt=""
          loading="lazy"
          width="400"
          height="300"
        />
      ) : (
        <span className="wv-card__img" />
      )}
      <span className="wv-card__body">
        <span className="wv-card__title" lang={loc.language} dir={dir}>
          {loc.title}
        </span>
        <span className="wv-card__desc" lang={loc.language} dir={dir}>
          {loc.description}
        </span>
        <span className="wv-chips">
          <span className="wv-chip">{t(`type.${item.contentType}`)}</span>
          <span className="wv-chip">
            {t('common.ages', { min: item.ageMin, max: item.ageMax })}
          </span>
          <span className="wv-chip wv-chip--lang">
            {loc.language.toUpperCase()}
          </span>
          {plus ? (
            <span
              className="wv-chip wv-chip--plus"
              data-testid="plus-badge"
              data-locked={shut}
              title={t('plus.badgeLabel')}
            >
              <span aria-hidden="true">{shut ? '🔒' : '⭐'}</span>{' '}
              {t('plus.badge')}
              <span className="wv-sr-only"> — {t('plus.badgeLabel')}</span>
            </span>
          ) : null}
          {item.isSample ? (
            <span className="wv-chip wv-chip--sample">
              {t('common.sample')}
            </span>
          ) : null}
        </span>
      </span>
    </Link>
  )
}
