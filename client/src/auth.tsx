import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { api, clearAccessToken, getAccessToken, setAccessToken, type User } from './api'

type AuthState = {
  user: User | null
  loading: boolean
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

  useEffect(() => {
    const initAuth = async () => {
      const token = getAccessToken()

      if (token) {
        // We have an access token — validate it via /me
        try {
          const { user } = await api.me()
          setUser(user)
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
    try {
      const { accessToken } = await api.refresh()
      setAccessToken(accessToken)
      const { user } = await api.me()
      setUser(user)
    } catch {
      clearAccessToken()
      setUser(null)
    }
  }

  const login = useCallback(async (email: string, password: string) => {
    const { accessToken, user } = await api.login({ email, password })
    setAccessToken(accessToken)
    setUser(user)
    return user
  }, [])

  const signup = useCallback(
    async (name: string, email: string, phone: string, password: string) => {
      const { accessToken, user } = await api.signup({
        name,
        email,
        phone,
        password,
      })
      setAccessToken(accessToken)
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
    clearAccessToken()
    setUser(null)
  }, [])

  const updateUser = useCallback((next: User) => {
    setUser(next)
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, loading, login, signup, logout, updateUser }}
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
