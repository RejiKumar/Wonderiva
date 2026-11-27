import { lazy, Suspense, useEffect } from 'react'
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
import { loadLanguage } from './i18n'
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

function RootRedirect() {
  const { search } = useLocation()
  return <Navigate to={`/${detectLanguage()}${search}`} replace />
}

/** Guards /:ui — an unknown first segment is treated as a path under the default language. */
function UiGuard() {
  const { ui } = useParams()
  const { pathname, search } = useLocation()
  if (!isSupported(ui))
    return <Navigate to={`/${detectLanguage()}${pathname}${search}`} replace />
  return <Layout />
}

/** The grown-up account lives outside /:ui, so load the visitor's detected language itself (I18N-2/3). */
function DetectedLanguage({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    void loadLanguage(detectLanguage())
  }, [])
  return <>{children}</>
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
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route
        path="/parent/reset"
        element={
          <DetectedLanguage>
            <ResetPassword />
          </DetectedLanguage>
        }
      />
      <Route
        path="/parent"
        element={
          <DetectedLanguage>
            <RequireAuth>
              <ParentArea />
            </RequireAuth>
          </DetectedLanguage>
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
