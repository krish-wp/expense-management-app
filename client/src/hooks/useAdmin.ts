import { useEffect, useState } from "react"
import { api, type AdminStats, type AdminUser, type User } from "../api"

export function useAdmin() {
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        setLoading(true)
        const [statsRes, usersRes] = await Promise.all([
          api.adminGetStats(),
          api.adminGetUsers(undefined, 50),
        ])
        if (!cancelled) {
          setStats(statsRes.stats)
          setUsers(usersRes.users)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load admin data")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  const isAdmin = (user: User | null | undefined) => user?.role === "ADMIN"

  return { stats, users, loading, error, isAdmin }
}

export function requireAdminUser(user: User | null | undefined, navigate: (to: string) => void) {
  if (!user || user.role !== "ADMIN") {
    navigate("/")
    return false
  }
  return true
}
