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
import { Activity } from './pages/Activity'
import { ExpenseDetail } from './pages/ExpenseDetail'
import { Friend } from './pages/Friend'
import { Home } from './pages/Home'
import { Login } from './pages/Login'
import { Profile } from './pages/Profile'
import { Requests } from './pages/Requests'
import { Signup } from './pages/Signup'

function AppLayout() {
  return (
    <ToastProvider>
      <AppHeader />
      <Outlet />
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
