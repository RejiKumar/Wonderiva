import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
} from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGUAGES, isSupported } from '../i18n/languages'
import { requestLanguage } from '../i18n'
import { selectorValue, useLanguageState } from '../i18n/useLanguageState'
import { CORRECTION, useStartPageLanguage } from '../i18n/useStartPageLanguage'
import LanguageNotice from '../components/LanguageNotice'
import { SECTIONS } from '../lib/sections'

/** Language shell for /:ui/* — asks for the language in the address and renders the chrome (I18N-9). */
export default function Layout() {
  const { t } = useTranslation()
  const { ui = 'en' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const main = useRef<HTMLElement>(null)
  const language = useLanguageState()

  useStartPageLanguage(ui)

  // Before paint, so the selector never flashes the old value after a choice.
  useLayoutEffect(() => {
    if (isSupported(ui)) requestLanguage(ui)
  }, [ui])

  // The start page moving itself to the saved language is not a route change the reader made (L-3).
  const corrected =
    useNavigationType() === 'REPLACE' &&
    !!(location.state as Partial<typeof CORRECTION> | null)?.correction

  // `main` is replaced for each new page, and kept through a correction so focus inside it survives.
  const [page, setPage] = useState({ path: location.pathname, key: 0 })
  if (page.path !== location.pathname)
    setPage({
      path: location.pathname,
      key: corrected ? page.key : page.key + 1,
    })

  // Move focus to main content on route change (screen reader + keyboard users, A11Y-1)
  const visited = useRef(location.pathname)
  useEffect(() => {
    if (visited.current === location.pathname) return
    visited.current = location.pathname
    if (!corrected) main.current?.focus({ preventScroll: false })
  }, [location.pathname, corrected])

  function switchLanguage(next: string) {
    // The address already asks for it (its download failed): ask again.
    if (next === ui) {
      requestLanguage(next)
      return
    }
    // Interface language only: content-language preference lives in AppState and is untouched (I18N-2).
    const rest = location.pathname.replace(/^\/[^/]+/, '')
    navigate(`/${next}${rest}${location.search}`)
  }

  return (
    <div className="wv-root" data-ui={ui}>
      <a
        className="wv-skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          main.current?.focus()
        }}
      >
        {t('app.skip')}
      </a>
      <header className="wv-header">
        <div className="wv-container wv-header__bar">
          <Link
            to={`/${ui}`}
            className="wv-logo"
            aria-label={`${t('app.title')} — ${t('nav.home')}`}
          >
            {t('app.title')}
          </Link>
          <nav className="wv-nav" aria-label={t('nav.main')}>
            <NavLink to={`/${ui}`} end>
              {t('nav.home')}
            </NavLink>
            {SECTIONS.map((s) => (
              <NavLink key={s.path} to={`/${ui}/${s.path}`}>
                {t(`nav.${s.nav}`)}
              </NavLink>
            ))}
            <NavLink to={`/${ui}/search`}>{t('nav.search')}</NavLink>
            <NavLink to={`/${ui}/parents`}>{t('nav.parents')}</NavLink>
          </nav>
          <div className="wv-langselect">
            <label htmlFor="ui-lang">{t('nav.interfaceLanguage')}</label>
            <select
              id="ui-lang"
              className="wv-select"
              value={selectorValue(language)}
              data-language-control
              aria-busy={language.status === 'loading'}
              onChange={(e) => switchLanguage(e.target.value)}
              data-testid="ui-language"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} lang={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>
      <main
        id="main"
        ref={main}
        tabIndex={-1}
        className="wv-container wv-page-enter"
        key={page.key}
      >
        <Outlet />
        <LanguageNotice tone="child" onRetry={requestLanguage} />
      </main>
      <footer className="wv-footer">
        <div className="wv-container">
          <p>
            {t('app.title')} — {t('app.tagline')}. {t('footer.made')}
          </p>
          <p>{t('footer.sample')}</p>
        </div>
      </footer>
    </div>
  )
}
