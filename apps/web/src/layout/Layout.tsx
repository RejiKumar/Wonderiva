import { useEffect, useRef } from 'react'
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGUAGES, isSupported } from '../i18n/languages'
import { loadLanguage } from '../i18n'
import { SECTIONS } from '../lib/sections'

/** Language shell for /:ui/* — validates the prefix, loads the bundle, sets lang/dir, renders chrome. */
export default function Layout() {
  const { t } = useTranslation()
  const { ui = 'en' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const main = useRef<HTMLElement>(null)

  useEffect(() => {
    if (isSupported(ui)) void loadLanguage(ui)
  }, [ui])

  // Move focus to main content on route change (screen reader + keyboard users, A11Y-1)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    main.current?.focus({ preventScroll: false })
  }, [location.pathname])

  function switchLanguage(next: string) {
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
              value={ui}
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
        key={location.pathname}
      >
        <Outlet />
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
