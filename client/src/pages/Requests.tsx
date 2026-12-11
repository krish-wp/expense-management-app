import { useCallback, useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { api, type Friendship } from '../api'
import { useAuth } from '../auth'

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
      <main className="mx-auto max-w-lg px-4 py-8 text-sm text-neutral-500">
        Loading…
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
    <main className="mx-auto max-w-lg px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Requests</h1>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}

      <section className="mt-8">
        <h2 className="text-sm font-medium">Incoming</h2>
        <ul className="mt-2 divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
          {incoming.length === 0 && (
            <li className="px-4 py-4 text-sm text-neutral-500">None</li>
          )}
          {incoming.map((f) => (
            <li
              key={f.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">{f.friend.name}</p>
                <p className="truncate text-neutral-600">{f.friend.email}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => respond(f.id, 'accept')}
                  className="rounded bg-indigo-600 px-2.5 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Accept
                </button>
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => respond(f.id, 'reject')}
                  className="rounded border border-neutral-300 px-2.5 py-1.5 text-xs hover:bg-neutral-100 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-medium">Outgoing</h2>
        <ul className="mt-2 divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
          {outgoing.length === 0 && (
            <li className="px-4 py-4 text-sm text-neutral-500">None</li>
          )}
          {outgoing.map((f) => (
            <li key={f.id} className="px-4 py-3 text-sm">
              <p className="font-medium">{f.friend.name}</p>
              <p className="truncate text-neutral-600">{f.friend.email}</p>
              <p className="mt-1 text-xs text-neutral-500">Pending</p>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
