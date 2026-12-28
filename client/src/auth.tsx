import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api, clearAuthTokens, getAccessToken, getRefreshToken, setAccessToken, setRefreshToken, type User } from './api'

type AuthState = {
  user: User | null
  loading: boolean
  sessionExpired: boolean
  login: (email: string, password: string) => Promise<User>
  signup: (
    name: string,
    email: string,
    phone: string,
    password: string,
  ) => Promise<void>
  logout: () => void
  updateUser: (user: User) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [refreshTimer, setRefreshTimer] = useState<ReturnType<typeof setTimeout> | null>(null)

  // Access token expires in 15 minutes — proactively refresh at 12 minutes
  // so the user never hits a 401 during normal usage.
  useEffect(() => {
    if (!user) {
      if (refreshTimer) clearTimeout(refreshTimer)
      setRefreshTimer(null)
      return
    }
    const timer = setTimeout(async () => {
      try {
        const { accessToken, refreshToken } = await api.refresh()
        setAccessToken(accessToken)
        setRefreshToken(refreshToken)
      } catch {
        // Refresh will be retried on next API call or page reload
      }
    }, 12 * 60 * 1000)
    setRefreshTimer(timer)
    return () => clearTimeout(timer)
  }, [user])

  useEffect(() => {
    const initAuth = async () => {
      const token = getAccessToken()

      if (token) {
        // We have an access token — validate it via /me
        try {
          const { user } = await api.me()
          setUser(user)
          setSessionExpired(false)
        } catch {
          // /me failed (expired/invalid token) — try refreshing via cookie
          await refreshAndSetUser()
        }
      } else {
        // No access token in memory — try to refresh via HttpOnly cookie
        await refreshAndSetUser()
      }
      setLoading(false)
    }

    initAuth()
  }, [])

  async function refreshAndSetUser() {
    // Captured before the attempt: a definitive failure clears stored tokens
    // inside refreshAccessToken(), so "did we have a session?" must be read
    // up front to tell an expired session apart from a first-time visitor.
    const hadStoredSession = getRefreshToken() !== null
    try {
      const { accessToken, refreshToken } = await api.refresh()
      setAccessToken(accessToken)
      setRefreshToken(refreshToken)
      const { user } = await api.me()
      setUser(user)
      setSessionExpired(false)
    } catch {
      // Tokens are cleared inside refreshAccessToken() only on a definitive
      // 401/403 — never on a network error — so nothing to clear here.
      setUser(null)
      setSessionExpired(hadStoredSession)
    }
  }

  const login = useCallback(async (email: string, password: string) => {
    setSessionExpired(false)
    const { accessToken, refreshToken, user } = await api.login({ email, password })
    setAccessToken(accessToken)
    setRefreshToken(refreshToken)
    setUser(user)
    return user
  }, [])

  const signup = useCallback(
    async (name: string, email: string, phone: string, password: string) => {
      setSessionExpired(false)
      const { accessToken, refreshToken, user } = await api.signup({
        name,
        email,
        phone,
        password,
      })
      setAccessToken(accessToken)
      setRefreshToken(refreshToken)
      setUser(user)
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      // Ignore logout errors — clear state regardless
    }
    clearAuthTokens()
    setUser(null)
    setSessionExpired(false)
  }, [])

  const updateUser = useCallback((next: User) => {
    setUser(next)
  }, [])

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer)
    }
  }, [refreshTimer])

  return (
    <AuthContext.Provider
      value={{ user, loading, sessionExpired, login, signup, logout, updateUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
