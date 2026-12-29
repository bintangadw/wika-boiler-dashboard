import { lazy, Suspense, useState, useEffect } from 'react'
import Navbar from './components/Navbar'
import { useLive } from './monitoring'
import { clearSession, currentSession } from './session'
import { overviewPath, plcs, plcPath, routeAtPath } from './config/plcs'
import './dashboard.css'
import LiveView from './pages/LiveView'
import OverviewView from './pages/OverviewView'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'

const StatsView = lazy(() => import('./pages/StatsView'))

function App() {
  const [route, setRoute] = useState(() => routeAtPath(location.pathname))
  const [plc, setPlc] = useState(() => routeAtPath(location.pathname)?.plc ?? plcs[0])
  const resetToken = new URLSearchParams(location.search).get('token')

  useEffect(() => {
    function onPop() {
      const next = routeAtPath(location.pathname)
      setRoute(next)
      if (next?.plc) setPlc(next.plc)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (route?.redirect) {
      window.history.replaceState(null, '', plcPath(plcs[0]) + location.search)
    }
  }, [route])

  useEffect(() => {
    document.title = !route ? 'Rute tidak ditemukan | WIKA Beton'
      : route.kind === 'overview' ? 'Overview Water Heater | WIKA Beton'
        : `Water Heater ${plc.line} | WIKA Beton`
  }, [route, plc])

  function selectPlc(next) {
    if (next === plc && route?.kind === 'plc') return
    window.history.pushState(null, '', plcPath(next) + location.search)
    setPlc(next)
    setRoute({ kind: 'plc', plc: next })
    window.scrollTo(0, 0)
  }

  function openOverview() {
    if (route?.kind === 'overview') return
    window.history.pushState(null, '', overviewPath + location.search)
    setRoute({ kind: 'overview', plc: null })
    window.scrollTo(0, 0)
  }

  if (!route && !resetToken) {
    return <RouteNotFound onSelectPlc={selectPlc} onOverview={openOverview} />
  }

  return <AccountApp routeKind={route?.kind ?? 'plc'} plc={plc} selectPlc={selectPlc} openOverview={openOverview} />
}

function RouteNotFound({ onSelectPlc, onOverview }) {
  return (
    <main className="dashboard dashboard-monitor">
      <div className="dash-width dash-main">
        <section className="panel route-not-found" aria-labelledby="not-found-title">
          <h1 id="not-found-title">Rute tidak ditemukan</h1>
          <p>Pilih jalur yang tersedia untuk membuka dashboard.</p>
          <div className="overview-actions">
            <button className="action" onClick={() => onSelectPlc(plcs[0])}>PLC 1 · Jalur 2</button>
            <button className="action" onClick={() => onSelectPlc(plcs[1])}>PLC 2 · Jalur 5</button>
            <button className="action" onClick={onOverview}>Overview</button>
          </div>
        </section>
      </div>
    </main>
  )
}

function AccountApp({ routeKind, plc, selectPlc, openOverview }) {
  const resetToken = new URLSearchParams(location.search).get('token')
  const [authScreen, setAuthScreen] = useState(resetToken ? 'reset-password' : 'login')
  const [role, setRole] = useState(() => currentSession()?.role)
  const [expired, setExpired] = useState(false)

  useEffect(() => {
    function expire() {
      clearSession()
      setRole(null)
      setAuthScreen('login')
      setExpired(true)
    }
    function syncAccount(event) {
      if (['isLoggedIn', 'authToken', 'userRole', null].includes(event.key)) setRole(currentSession()?.role)
    }
    window.addEventListener('session-expired', expire)
    window.addEventListener('storage', syncAccount)
    return () => {
      window.removeEventListener('session-expired', expire)
      window.removeEventListener('storage', syncAccount)
    }
  }, [])

  function logout() {
    clearSession()
    setExpired(false)
    setAuthScreen('login')
    setRole(null)
  }

  if (!role && authScreen === 'login') return <LoginPage onLogin={setRole} expired={expired} plc={plc} />
  if (!role) {
    return (
      <div
        className="min-h-screen relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #0a1128 0%, #1e3a8a 25%, #1e40af 45%, #0c2461 65%, #030712 100%)',
        }}
      >
        {authScreen === 'register' && (
          <RegisterPage
            onRegisterSuccess={() => setAuthScreen('login')}
            onGoToLogin={() => setAuthScreen('login')}
          />
        )}
        {authScreen === 'forgot-password' && (
          <ForgotPasswordPage onGoToLogin={() => setAuthScreen('login')} />
        )}
        {authScreen === 'reset-password' && (
          <ResetPasswordPage
            token={resetToken}
            onResetSuccess={() => {
              window.history.replaceState({}, '', location.pathname)
              setAuthScreen('login')
            }}
          />
        )}
      </div>
    )
  }

  return (
    <Dashboard
      key={role} routeKind={routeKind} role={role} logout={logout}
      plc={plc} selectPlc={selectPlc} openOverview={openOverview}
    />
  )
}

function DashboardShell({ view, navigate, live, logout, plc, selectPlc, children }) {
  return (
    <div className="dashboard dashboard-monitor">
      <Navbar view={view} navigate={navigate} live={live} logout={logout} plc={plc} selectPlc={selectPlc} />
      {children}
    </div>
  )
}

function PlcDashboard({ role, logout, plc, selectPlc, view, navigate }) {
  const live = useLive(plc.id)
  const isAdmin = role === 'admin'
  return (
    <DashboardShell view={view} navigate={navigate} live={live} logout={logout} plc={plc} selectPlc={selectPlc}>
      <main key={plc.id} className="dash-width dash-main">
        <Suspense fallback={<p role="status">Memuat statistik…</p>}>
          {view === 'live' ? <LiveView live={live} isAdmin={isAdmin} plc={plc} /> : <StatsView isAdmin={isAdmin} plc={plc} />}
        </Suspense>
      </main>
    </DashboardShell>
  )
}

function OverviewDashboard({ logout, plc, selectPlc, navigate }) {
  const liveByPlc = {
    [plcs[0].id]: useLive(plcs[0].id),
    [plcs[1].id]: useLive(plcs[1].id),
  }
  return (
    <DashboardShell view="overview" navigate={navigate} live={null} logout={logout} plc={plc} selectPlc={selectPlc}>
      <main className="dash-width dash-main">
        <OverviewView lives={liveByPlc} onOpen={(target, next) => navigate(next, target)} />
      </main>
    </DashboardShell>
  )
}

function Dashboard({ role, logout, plc, selectPlc, openOverview, routeKind }) {
  const [view, setView] = useState(() => localStorage.getItem('dashboardView') === 'stats' ? 'stats' : 'live')

  function navigate(next, target = plc) {
    if (next === 'overview') {
      openOverview()
      return
    }
    setView(next)
    localStorage.setItem('dashboardView', next)
    if (routeKind === 'overview') selectPlc(target)
    window.scrollTo(0, 0)
  }

  if (routeKind === 'overview') {
    return (
      <OverviewDashboard
        logout={logout} plc={plc} selectPlc={selectPlc} navigate={navigate}
      />
    )
  }
  return (
    <PlcDashboard
      role={role} logout={logout} plc={plc} selectPlc={selectPlc}
      view={view} navigate={navigate}
    />
  )
}

export default App
