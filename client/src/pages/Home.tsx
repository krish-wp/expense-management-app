import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { api, formatPaise, type Balance, type Friendship } from '../api'
import { useAuth } from '../auth'

export function Home() {
  const { user, loading, logout } = useAuth()
  const [friends, setFriends] = useState<Friendship[]>([])
  const [balances, setBalances] = useState<Map<string, Balance>>(new Map())
  const [pendingCount, setPendingCount] = useState(0)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [accepted, pending, allBalances] = await Promise.all([
      api.listFriendships('ACCEPTED'),
      api.listFriendships('PENDING'),
      api.getAllBalances(),
    ])
    setFriends(accepted.friendships)
    setPendingCount(
      pending.friendships.filter((f) => f.direction === 'incoming').length,
    )
    setBalances(
      new Map(allBalances.balances.map((b) => [b.friendshipId, b])),
    )
  }, [])

  useEffect(() => {
    if (!user) return
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load friends'),
    )
  }, [user, load])

  if (loading) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-sm text-neutral-500">
        Loading…
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setBusy(true)
    try {
      await api.sendFriendRequest(email)
      setEmail('')
      setMessage('Request sent')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  function balanceBadge(f: Friendship) {
    const b = balances.get(f.id)
    if (!b || b.netPaise === 0) {
      return <span className="text-xs text-neutral-500">settled up</span>
    }
    if (b.netPaise > 0) {
      return (
        <span className="text-xs font-medium text-green-700">
          owes you {formatPaise(b.netPaise)}
        </span>
      )
    }
    return (
      <span className="text-xs font-medium text-red-700">
        you owe {formatPaise(-b.netPaise)}
      </span>
    )
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Hi, {user.name}
          </h1>
          <p className="mt-1 text-sm text-neutral-600">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="rounded border border-neutral-300 px-3 py-1.5 text-sm"
        >
          Log out
        </button>
      </div>

      <div className="mt-6 flex items-center justify-between text-sm">
        <h2 className="font-medium">Friends</h2>
        <Link to="/friends/requests" className="underline">
          Requests{pendingCount > 0 ? ` (${pendingCount})` : ''}
        </Link>
      </div>

      <form onSubmit={onAdd} className="mt-4 flex gap-2">
        <input
          type="email"
          required
          placeholder="Friend's email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-w-0 flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          Add
        </button>
      </form>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {message && <p className="mt-2 text-sm text-green-700">{message}</p>}

      <ul className="mt-6 divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
        {friends.length === 0 && (
          <li className="px-4 py-6 text-sm text-neutral-500">
            No friends yet. Search by email above.
          </li>
        )}
        {friends.map((f) => (
          <li key={f.id}>
            <Link
              to={`/friends/${f.id}`}
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-neutral-50"
            >
              <div className="min-w-0">
                <p className="font-medium">{f.friend.name}</p>
                <p className="truncate text-neutral-600">{f.friend.email}</p>
              </div>
              {balanceBadge(f)}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
