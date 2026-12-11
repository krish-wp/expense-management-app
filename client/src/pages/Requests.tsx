import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Inbox, Send } from 'lucide-react'
import { api, type Friendship } from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { Spinner } from '../components/Spinner'

export function Requests() {
  const { user, loading } = useAuth()
  const [items, setItems] = useState<Friendship[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { friendships } = await api.listFriendships('PENDING')
    setItems(friendships)
  }, [])

  useEffect(() => {
    if (!user) return
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    )
  }, [user, load])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <Spinner />
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  async function respond(id: string, action: 'accept' | 'reject') {
    setError(null)
    setBusyId(id)
    try {
      await api.respondFriendRequest(id, action)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const incoming = items.filter((f) => f.direction === 'incoming')
  const outgoing = items.filter((f) => f.direction === 'outgoing')

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Requests</h1>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          Incoming
        </h2>
        <ul className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
          {incoming.length === 0 && (
            <li>
              <EmptyState
                icon={Inbox}
                title="No incoming requests"
                hint="When someone finds you by email, the request shows up here."
              />
            </li>
          )}
          {incoming.map((f) => (
            <li
              key={f.id}
              className="flex items-center justify-between gap-3 border-t border-neutral-100 px-4 py-3.5 first:border-t-0 hover:bg-neutral-50 transition-colors"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={f.friend.name} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{f.friend.name}</p>
                  <p className="truncate text-xs text-neutral-500">
                    {f.friend.email}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => respond(f.id, 'accept')}
                  className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
                >
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => respond(f.id, 'reject')}
                  className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          Outgoing
        </h2>
        <ul className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
          {outgoing.length === 0 && (
            <li>
              <EmptyState
                icon={Send}
                title="No outgoing requests"
                hint="Requests you send will show up here until answered."
              />
            </li>
          )}
          {outgoing.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-3 border-t border-neutral-100 px-4 py-3.5 first:border-t-0 hover:bg-neutral-50 transition-colors"
            >
              <Avatar name={f.friend.name} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.friend.name}</p>
                <p className="truncate text-xs text-neutral-500">{f.friend.email}</p>
              </div>
              <span className="shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-500">
                Pending
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
