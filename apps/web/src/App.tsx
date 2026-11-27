import { lazy, Suspense, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom'
import { applyUiConfigCssVars } from './config/ui.config'
import { DEFAULT_LANGUAGE, detectLanguage, isSupported } from './i18n/languages'
import { requestLanguage } from './i18n'
import { AccountLanguageProvider } from './i18n/accountLanguage'
import { useAccountLanguage } from './i18n/accountLanguageContext'
import { FROM_START } from './i18n/useStartPageLanguage'
import LanguageNotice from './components/LanguageNotice'
import Layout from './layout/Layout'
import Catalogue from './pages/Catalogue'
import Detail from './pages/Detail'
import Explore, { CountryPage } from './pages/Explore'
import Home from './pages/Home'
import NotFoundPage from './pages/NotFoundPage'
import Parents from './pages/Parents'
import SearchPage from './pages/SearchPage'
import ParentArea from './routes/ParentArea'
import RequireAuth from './routes/RequireAuth'
import ResetPassword from './routes/ResetPassword'
import { useData } from './state/DataContext'

applyUiConfigCssVars()

const Admin = lazy(() => import('./pages/Admin'))

/** The start page opens in the saved language, as far as it is known (D3). */
function RootRedirect() {
  const { search } = useLocation()
  const { start } = useAccountLanguage()
  return <Navigate to={`/${start}${search}`} replace state={FROM_START} />
}

/** Guards /:ui — an unknown first segment is treated as a path under the default language. */
function UiGuard() {
  const { ui } = useParams()
  const { pathname, search } = useLocation()
  if (!isSupported(ui))
    return <Navigate to={`/${detectLanguage()}${pathname}${search}`} replace />
  return <Layout />
}

/** The grown-up account lives outside /:ui, so it asks for its language itself (I18N-9, ACC-10). */
function GrownUpLanguage({ children }: { children: React.ReactNode }) {
  const { target, restore, isChoosing, leave, retryLanguage } =
    useAccountLanguage()
  useLayoutEffect(() => leave, [leave])
  useLayoutEffect(() => {
    if (!isChoosing()) requestLanguage(target)
  }, [target, restore, isChoosing])
  return (
    <>
      {children}
      <LanguageNotice tone="parent" onRetry={retryLanguage} />
    </>
  )
}

function SourceGate({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const { source } = useData()
  if (source === 'unconfigured')
    return (
      <div
        className="wv-status wv-status--error"
        role="alert"
        data-testid="unconfigured"
      >
        {t('common.unconfigured')}
      </div>
    )
  return <>{children}</>
}

export default function App() {
  return (
    <AccountLanguageProvider>
      <AppRoutes />
    </AccountLanguageProvider>
  )
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route
        path="/parent/reset"
        element={
          <GrownUpLanguage>
            <ResetPassword />
          </GrownUpLanguage>
        }
      />
      <Route
        path="/parent"
        element={
          <GrownUpLanguage>
            <RequireAuth>
              <ParentArea />
            </RequireAuth>
          </GrownUpLanguage>
        }
      />
      <Route path="/:ui" element={<UiGuard />}>
        <Route
          index
          element={
            <SourceGate>
              <Home />
            </SourceGate>
          }
        />
        <Route path="search" element={<SearchPage />} />
        <Route path="parents" element={<Parents />} />
        <Route path="explore" element={<Explore />} />
        <Route path="explore/country/:code" element={<CountryPage />} />
        <Route
          path="admin"
          element={
            <Suspense fallback={null}>
              <Admin />
            </Suspense>
          }
        />
        <Route path=":section" element={<Catalogue />} />
        <Route path=":section/:slug" element={<Detail />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route
        path="*"
        element={<Navigate to={`/${DEFAULT_LANGUAGE}`} replace />}
      />
    </Routes>
  )
}
