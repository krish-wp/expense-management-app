import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from 'react-router-dom'
import { AuthProvider } from './auth'
import { AppHeader } from './components/AppHeader'
import { BottomNav } from './components/BottomNav'
import { ToastProvider } from './components/Toast'
import { useBackButton } from './hooks/useBackButton'
import { Activity } from './pages/Activity'
import { ExpenseDetail } from './pages/ExpenseDetail'
import { Friend } from './pages/Friend'
import { Home } from './pages/Home'
import { Invite } from './pages/Invite'
import { InviteFriend } from './pages/InviteFriend'
import { Login } from './pages/Login'
import { Notifications } from './pages/Notifications'
import { Profile } from './pages/Profile'
import { Requests } from './pages/Requests'
import { Signup } from './pages/Signup'

function AppLayout() {
  useBackButton()
  return (
    <ToastProvider>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-card"
      >
        Skip to content
      </a>
      <AppHeader />
      <div id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </div>
      <BottomNav />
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
            <Route path="/friends/:friendshipId" element={<Friend />} />
            <Route
              path="/friends/:friendshipId/activity"
              element={<Activity />}
            />
            <Route path="/expenses/:expenseId" element={<ExpenseDetail />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
