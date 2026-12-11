import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowRight, UserPlus, Users } from 'lucide-react'
import { api, formatPaise, type Balance, type Friendship } from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { Spinner } from '../components/Spinner'

export function Home() {
  const { user, loading } = useAuth()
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

  useEffect(() => {
    if (!message) return
    const t = setTimeout(() => setMessage(null), 2500)
    return () => clearTimeout(t)
  }, [message])

  const totals = useMemo(() => {
    let get = 0
    let pay = 0
    for (const b of balances.values()) {
      if (b.netPaise > 0) get += b.netPaise
      else pay += -b.netPaise
    }
    return { get, pay }
  }, [balances])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <Spinner />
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
      return (
        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-500">
          All settled
        </span>
      )
    }
    if (b.netPaise > 0) {
      return (
        <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 tabular-nums">
          You get {formatPaise(b.netPaise)}
        </span>
      )
    }
    return (
      <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 tabular-nums">
        You pay {formatPaise(-b.netPaise)}
      </span>
    )
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">
        Hi, {user.name}
      </h1>
      <p className="mt-1 text-sm text-neutral-500">{user.email}</p>

      <div className="mt-6 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-4 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            You get
          </p>
          <p className="mt-1 text-3xl font-semibold tracking-tight text-green-700 tabular-nums">
            {formatPaise(totals.get)}
          </p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white px-4 py-4 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            You pay
          </p>
          <p className="mt-1 text-3xl font-semibold tracking-tight text-red-700 tabular-nums">
            {formatPaise(totals.pay)}
          </p>
        </div>
      </div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          Friends
        </h2>
        <Link
          to="/friends/requests"
          className="rounded-lg px-2 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
        >
          Requests{pendingCount > 0 ? ` (${pendingCount})` : ''}
        </Link>
      </div>

      <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-card">
        <form onSubmit={onAdd} className="flex gap-2">
          <label htmlFor="friend-email" className="sr-only">
            Friend&apos;s email
          </label>
          <input
            id="friend-email"
            type="email"
            required
            placeholder="Friend's email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
          />
          <button
            type="submit"
            disabled={busy}
            aria-label="Send friend request"
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
          >
            <UserPlus size={16} aria-hidden="true" />
            Add
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
        {message && <p className="mt-2 text-sm text-green-700">{message}</p>}
      </div>

      <ul className="mt-4 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
        {friends.length === 0 && (
          <li>
            <EmptyState
              icon={Users}
              title="No friends yet"
              hint="Search by email above to send a request."
            />
          </li>
        )}
        {friends.map((f) => (
          <li key={f.id} className="border-t border-neutral-100 first:border-t-0">
            <Link
              to={`/friends/${f.id}`}
              className="flex items-center gap-3 px-4 py-3.5 hover:bg-neutral-50 transition-colors"
            >
              <Avatar name={f.friend.name} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.friend.name}</p>
                <p className="truncate text-xs text-neutral-500">
                  {f.friend.email}
                </p>
              </div>
              {balanceBadge(f)}
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="shrink-0 text-neutral-400"
              />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
