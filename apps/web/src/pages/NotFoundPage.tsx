import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSeo } from '../lib/seo'
import { useUiLang } from '../state/useCatalogue'

export default function NotFoundPage() {
  const { t } = useTranslation()
  const ui = useUiLang()
  useSeo({ title: t('notFound.title'), path: '', ui, noindex: true })
  return (
    <div className="wv-status" data-testid="not-found" role="alert">
      <h1>{t('notFound.title')}</h1>
      <p>{t('notFound.message')}</p>
      <Link className="wv-btn" to={`/${ui}`}>
        {t('nav.home')}
      </Link>
    </div>
  )
}
