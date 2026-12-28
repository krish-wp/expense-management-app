import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom'
import { lazy, Suspense, useEffect } from 'react'
import { AuthProvider } from './auth'
import { AppHeader } from './components/AppHeader'
import { BottomNav } from './components/BottomNav'
import { ToastProvider, useToast } from './components/Toast'
import { useBackButton } from './hooks/useBackButton'
import { Activity } from './pages/Activity'
import { ExpenseDetail } from './pages/ExpenseDetail'
import { ForgotPassword } from './pages/ForgotPassword'
import { Friend } from './pages/Friend'
import { Friends } from './pages/Friends'
import { Home } from './pages/Home'
import { Invite } from './pages/Invite'
import { InviteFriend } from './pages/InviteFriend'
import { Login } from './pages/Login'
import { Notifications } from './pages/Notifications'
import { Profile } from './pages/Profile'
import { Requests } from './pages/Requests'
import { ResetPassword } from './pages/ResetPassword'
import { Signup } from './pages/Signup'
import { Spinner } from './components/Spinner'
import { ErrorBoundary } from './components/ErrorBoundary'
const AdminDashboard = lazy(() => import('./pages/admin/Dashboard').then((m) => ({ default: m.AdminDashboard })))
const AdminUsers = lazy(() => import('./pages/admin/Users').then((m) => ({ default: m.AdminUsers })))
const AdminFriendships = lazy(() => import('./pages/admin/Friendships').then((m) => ({ default: m.AdminFriendships })))
const AdminExpenses = lazy(() => import('./pages/admin/Expenses').then((m) => ({ default: m.AdminExpenses })))
const AdminSettlements = lazy(() => import('./pages/admin/Settlements').then((m) => ({ default: m.AdminSettlements })))
const AdminInvitations = lazy(() => import('./pages/admin/Invitations').then((m) => ({ default: m.AdminInvitations })))
const AdminNotifications = lazy(() => import('./pages/admin/Notifications').then((m) => ({ default: m.AdminNotifications })))
import { useAuth } from './auth'

/**
 * Explains an auth redirect instead of silently dumping the user on /login.
 * Only fires when a real stored session was rejected (see auth.tsx) —
 * first-time visitors never see it.
 */
function SessionExpiredNotice() {
  const { sessionExpired } = useAuth()
  const { showToast } = useToast()

  useEffect(() => {
    if (sessionExpired) {
      showToast('error', 'Your session expired — please log in again.')
    }
  }, [sessionExpired, showToast])

  return null
}

function AppLayout() {
  useBackButton()
  return (
    <ToastProvider>
      <SessionExpiredNotice />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#526832] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-card"
      >
        Skip to content
      </a>
      <AppHeader />
      <div id="main" tabIndex={-1} className="outline-none mobile-shell">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </div>
      <BottomNav />
    </ToastProvider>
  )
}

function AdminLayoutRoute() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <Spinner label="Checking admin access…" />
  if (!user) {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  if (user.role !== "ADMIN") {
    return <Navigate to="/" replace />
  }
  return (
    <ToastProvider>
      <ErrorBoundary>
        <Suspense fallback={<Spinner label="Loading admin console…" />}>
          <Outlet />
        </Suspense>
      </ErrorBoundary>
    </ToastProvider>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/friends/requests" element={<Requests />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/invite/:token" element={<Invite />} />
            <Route path="/invite-friend" element={<InviteFriend />} />
            <Route path="/friends" element={<Friends />} />
            <Route path="/friends/:friendshipId" element={<Friend />} />
            <Route
              path="/friends/:friendshipId/activity"
              element={<Activity />}
            />
            <Route path="/expenses/:expenseId" element={<ExpenseDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
          </Route>
          <Route element={<AdminLayoutRoute />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            <Route path="/admin/friendships" element={<AdminFriendships />} />
            <Route path="/admin/expenses" element={<AdminExpenses />} />
            <Route path="/admin/settlements" element={<AdminSettlements />} />
            <Route path="/admin/invitations" element={<AdminInvitations />} />
            <Route path="/admin/notifications" element={<AdminNotifications />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
