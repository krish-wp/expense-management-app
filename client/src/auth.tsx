import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  api,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
  setOnSessionExpired,
  setRefreshToken,
  type User,
} from './api'

const PROACTIVE_REFRESH_MS = 12 * 60 * 1000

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
  const userRef = useRef<User | null>(null)
  const lastRefreshAtRef = useRef<number>(0)

  useEffect(() => {
    userRef.current = user
  }, [user])

  // Sync definitive refresh failures (401/403) from api.ts back into React
  // state so protected components unmount instead of polling with 401s.
  useEffect(() => {
    setOnSessionExpired(() => {
      if (!userRef.current) return
      userRef.current = null
      setUser(null)
      setSessionExpired(true)
    })
    return () => setOnSessionExpired(null)
  }, [])

  // Access token expires in 15 minutes — proactively refresh every 12 minutes
  // (and immediately when a tab resumes after being hidden past 12 minutes)
  // so active sessions stay alive across hours without hitting 401s.
  useEffect(() => {
    if (!user) return
    lastRefreshAtRef.current = Date.now()
    let cancelled = false

    const doRefresh = async () => {
      try {
        const { accessToken, refreshToken } = await api.refresh()
        if (cancelled) return
        lastRefreshAtRef.current = Date.now()
        setAccessToken(accessToken)
        setRefreshToken(refreshToken)
      } catch {
        // Definitive 401/403 is handled via setOnSessionExpired above.
        // Transient failures (offline/5xx) retry on next tick or API call.
      }
    }

    const timer = window.setInterval(() => {
      void doRefresh()
    }, PROACTIVE_REFRESH_MS)

    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastRefreshAtRef.current >= PROACTIVE_REFRESH_MS) {
        void doRefresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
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
    const pending = api.logout().catch(() => {
      // Ignore logout network errors — local session is cleared immediately.
    })
    clearAuthTokens()
    userRef.current = null
    setUser(null)
    setSessionExpired(false)
    await pending
  }, [])

  const updateUser = useCallback((next: User) => {
    setUser(next)
  }, [])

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
