import { lazy, Suspense, Component, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
  Link,
  useLocation,
} from 'react-router-dom'
import { canLab, SessionProvider, useSession, WorkspaceProvider } from './state'
import '@fontsource-variable/manrope/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import './base.css'
const Public = lazy(() => import('./public/Public')),
  Auth = lazy(() => import('./auth/Auth')),
  Shell = lazy(() => import('./Shell')),
  Overview = lazy(() => import('./Overview')),
  Dev = lazy(() => import('./lab/Developer'))
const Network = lazy(() =>
    import('./network/Network').then((m) => ({ default: m.Network })),
  ),
  Monitor = lazy(() =>
    import('./network/Network').then((m) => ({ default: m.Monitoring })),
  )
const Incidents = lazy(() =>
    import('./investigate/Cases').then((m) => ({ default: m.Incidents })),
  ),
  Investigation = lazy(() =>
    import('./investigate/Cases').then((m) => ({ default: m.Investigation })),
  ),
  Response = lazy(() =>
    import('./investigate/Cases').then((m) => ({ default: m.ResponseCenter })),
  )
const Intelligence = lazy(() =>
    import('./analysis/Insights').then((m) => ({ default: m.Intelligence })),
  ),
  Reports = lazy(() =>
    import('./analysis/Insights').then((m) => ({ default: m.Reports })),
  ),
  Settings = lazy(() =>
    import('./personal/Personal').then((m) => ({ default: m.Settings })),
  )
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="statuspage">
        <h1>This view could not load.</h1>
        <p>Reopen the page to try again.</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Reload page
        </button>
        <a href="/">Return home</a>
      </main>
    ) : (
      this.props.children
    )
  }
}
function Guard() {
  const { ready, user } = useSession()
  return !ready ? (
    <Loading />
  ) : user ? (
    <WorkspaceProvider>
      <Outlet />
    </WorkspaceProvider>
  ) : (
    <Navigate replace to="/login" />
  )
}
function DevGuard() {
  const { user } = useSession()
  return canLab(user) ? (
    <Dev />
  ) : (
    <main className="statuspage">
      <h1>Access restricted</h1>
      <p>Laboratory access requires an enabled developer role.</p>
      <Link className="btn primary" to="/app">
        Return to overview
      </Link>
    </main>
  )
}
function Loading() {
  return (
    <div className="loader" role="status">
      <span />
      Loading KRONOS…
    </div>
  )
}
function RouteBoundary({ shell = false }: { shell?: boolean }) {
  const l = useLocation()
  return (
    <Boundary
      key={shell && l.pathname.startsWith('/app') ? '/app' : l.pathname}
    >
      <Suspense fallback={<Loading />}>
        <Outlet />
      </Suspense>
    </Boundary>
  )
}
function App() {
  const { pathname } = useLocation()
  useEffect(() => {
    const part = pathname.split('/').filter(Boolean).pop()
    document.title =
      (part ? part.replace(/[-_]/g, ' ') : 'Intelligence beyond threats') +
      ' · KRONOS'
  }, [pathname])
  return (
    <>
      <a href="#main-content" className="skip">
        Skip to content
      </a>
      <Routes>
        <Route element={<RouteBoundary shell />}>
          {[
            '/',
            '/technology',
            '/research',
            '/documentation',
            '/privacy',
            '/project',
          ].map((path) => (
            <Route key={path} path={path} element={<Public />} />
          ))}
          {[
            '/login',
            '/register',
            '/verify-otp',
            '/forgot-password',
            '/reset-password',
          ].map((path) => (
            <Route key={path} path={path} element={<Auth />} />
          ))}
          <Route element={<Guard />}>
            <Route path="/app" element={<Shell />}>
              <Route element={<RouteBoundary />}>
                <Route index element={<Overview />} />
                <Route path="network" element={<Network />} />
                <Route path="monitoring" element={<Monitor />} />
                <Route path="incidents" element={<Incidents />} />
                <Route path="incidents/:id" element={<Investigation />} />
                <Route path="response" element={<Response />} />
                <Route path="intelligence" element={<Intelligence />} />
                <Route path="reports" element={<Reports />} />
                <Route path="settings" element={<Settings />} />
                {[
                  'developer',
                  'developer/lab',
                  'developer/replay',
                  'developer/pcap',
                ].map((p) => (
                  <Route key={p} path={p} element={<DevGuard />} />
                ))}
              </Route>
            </Route>
          </Route>
          <Route
            path="*"
            element={
              <main className="statuspage">
                <h1>Page not found</h1>
                <Link className="btn primary" to="/">
                  Go home
                </Link>
              </main>
            }
          />
        </Route>
      </Routes>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <SessionProvider>
      <App />
    </SessionProvider>
  </BrowserRouter>,
)
