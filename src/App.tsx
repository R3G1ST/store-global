import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { I18nProvider, useI18n } from './lib/i18n'
import { AuthProvider } from './lib/AuthContext'
import { useStore } from './lib/useStore'
import { Header } from './components/Header'
import { Footer } from './components/Footer'
import { Catalog } from './components/Catalog'
import { NotFound } from './components/NotFound'

const AppDetail = lazy(() =>
  import('./components/AppDetail').then((module) => ({ default: module.AppDetail })),
)

const LiveRepo = lazy(() =>
  import('./components/LiveRepo').then((module) => ({ default: module.LiveRepo })),
)

const Profile = lazy(() =>
  import('./components/Profile').then((module) => ({ default: module.Profile })),
)

const Admin = lazy(() =>
  import('./components/Admin').then((module) => ({ default: module.Admin })),
)

function RouteFallback() {
  const { t } = useI18n()
  return (
    <main className="wrap detail-loading">
      <div className="loading">{t('loading')}</div>
    </main>
  )
}

function Shell() {
  const { data, loading, error } = useStore()
  const apps = data?.apps ?? []

  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Catalog apps={apps} loading={loading} error={error} />} />
        <Route
          path="/app/:slug"
          element={
            <Suspense fallback={<RouteFallback />}>
              <AppDetail apps={apps} />
            </Suspense>
          }
        />
        <Route
          path="/repo/:owner/:name"
          element={
            <Suspense fallback={<RouteFallback />}>
              <LiveRepo apps={apps} />
            </Suspense>
          }
        />
        <Route
          path="/profile"
          element={
            <Suspense fallback={<RouteFallback />}>
              <Profile apps={apps} />
            </Suspense>
          }
        />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<RouteFallback />}>
              <Admin />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer generatedAt={data?.generatedAt} />
    </>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </I18nProvider>
  )
}
