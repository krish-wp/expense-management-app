import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  Link2,
  UserPlus,
  Users,
} from 'lucide-react'
import { api, formatPaise, PUBLIC_ORIGIN, type Balance, type Friendship } from '../api'
import { useAuth } from '../auth'
import { useCountUp } from '../hooks/useCountUp'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { useFriendshipEvents } from '../hooks/useFriendshipEvents'

export function Home() {
  const { user, loading } = useAuth()
  const { showToast } = useToast()
  const [friends, setFriends] = useState<Friendship[]>([])
  const [balances, setBalances] = useState<Map<string, Balance>>(new Map())
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [inviteBusy, setInviteBusy] = useState(false)
  const [friendsLoading, setFriendsLoading] = useState(true)
  const [balancesLoading, setBalancesLoading] = useState(true)

  const loadFriends = useCallback(async () => {
    try {
      setFriendsLoading(true)
      const accepted = await api.listFriendships('ACCEPTED', true)
      setFriends(accepted.friendships)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load friends')
    } finally {
      setFriendsLoading(false)
    }
  }, [showToast])

  const loadBalances = useCallback(async () => {
    try {
      setBalancesLoading(true)
      const allBalances = await api.getAllBalances(true)
      setBalances(
        new Map(allBalances.balances.map((b) => [b.friendshipId, b])),
      )
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load balances')
    } finally {
      setBalancesLoading(false)
    }
  }, [showToast])

  const refreshHome = useCallback(async () => {
    if (!user) return
    try {
      const [accepted, allBalances] = await Promise.all([
        api.listFriendships('ACCEPTED', true),
        api.getAllBalances(true),
      ])
      setFriends(accepted.friendships)
      setBalances(
        new Map(allBalances.balances.map((balance) => [balance.friendshipId, balance])),
      )
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to refresh home')
    }
  }, [user, showToast])

  useFriendshipEvents(user ? null : undefined, refreshHome)

  useEffect(() => {
    if (!user) return
    loadFriends()
    loadBalances()
  }, [user, loadFriends, loadBalances])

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

  const netPaise = totals.get - totals.pay
  const netDisplay = useCountUp(Math.abs(netPaise))

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-20">
        <div className="space-y-6">
          <Skeleton width="30%" height="32px" />
          <div className="p-5">
            <Skeleton width="100%" height="40px" />
            <Skeleton width="40%" height="56px" />
          </div>
          <div className="p-4 space-y-3">
            <Skeleton width="100%" height="80px" />
            <Skeleton width="100%" height="80px" />
          </div>
        </div>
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
      await loadFriends()
      await loadBalances()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setBusy(false)
    }
  }

  async function onCopyInvite() {
    setError(null)
    setMessage(null)
    setInviteBusy(true)
    try {
      const active = await api.listInvitation()
      const invitation = active.invitation ?? (await api.createInvitation()).invitation
      const url = `${PUBLIC_ORIGIN}/invite/${invitation.token}`
      try {
        await navigator.clipboard.writeText(url)
        setMessage('Invite link copied')
      } catch {
        const ta = document.createElement('textarea')
        ta.value = url
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const copied = document.execCommand('copy')
        ta.remove()
        if (copied) setMessage('Invite link copied')
        else window.prompt('Copy your invite link', url)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invite link')
    } finally {
      setInviteBusy(false)
    }
  }

  function balanceChip(f: Friendship) {
    const b = balances.get(f.id)
    if (!b || b.netPaise === 0) {
      return (
        <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-bold text-neutral-500 tabular-nums whitespace-nowrap">
          {formatPaise(0)}
        </span>
      )
    }
    if (b.netPaise > 0) {
      return (
        <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-bold text-green-700 tabular-nums whitespace-nowrap">
          +{formatPaise(b.netPaise)}
        </span>
      )
    }
    return (
      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700 tabular-nums whitespace-nowrap">
        −{formatPaise(-b.netPaise)}
      </span>
    )
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-20">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-wrap-pretty">
        Hi, {user.name}
      </h1>
      <p className="mt-1 text-sm text-neutral-500">{user.email}</p>

      {/* Hero: one bold moment — the oversized balance numeral */}
      <div className="mt-6 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card">
        {balancesLoading ? (
          <div className="flex items-baseline gap-2">
            <Skeleton width="40%" height="40px" />
            <Skeleton width="60%" height="48px" />
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row items-start sm:items-baseline justify-between gap-2 sm:gap-3">
              <div className="min-w-0">
                <p className="text-xs font-normal text-neutral-500">
                  Your balance
                </p>
                <p className="mt-1 font-display whitespace-nowrap text-4xl sm:text-5xl font-bold tracking-tight tabular-nums text-neutral-900">
                  {netPaise >= 0 ? '+' : '−'}
                  {formatPaise(netDisplay)}
                </p>
              </div>
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                  netPaise > 0
                    ? 'bg-green-50 text-green-700'
                    : netPaise < 0
                      ? 'bg-red-50 text-red-700'
                      : 'bg-neutral-100 text-neutral-500'
                }`}
                aria-hidden="true"
              >
                {netPaise > 0 ? (
                  <ArrowDownLeft size={20} />
                ) : netPaise < 0 ? (
                  <ArrowUpRight size={20} />
                ) : (
                  <Check size={20} />
                )}
              </span>
            </div>
            <div className="mt-4 h-px bg-neutral-200" />
            {!friendsLoading && (
              <p className="mt-3 text-sm text-neutral-500">
                Across {friends.length}{' '}
                {friends.length === 1 ? 'friend' : 'friends'}
              </p>
            )}
          </>
        )}
      </div>

      {/* Connect: send request + invite link */}
      <div className="mt-8">
        <h2 className="text-sm font-semibold text-neutral-500">
          Connect
        </h2>
      </div>
      <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card">
        <form onSubmit={onAdd} className="flex gap-2 sm:flex-row sm:items-end">
          <label htmlFor="friend-email" className="sr-only">
            Friend&apos;s email
          </label>
          <div className="relative min-w-0 flex-1">
            <input
              id="friend-email"
              name="friend-email"
              autoComplete="off"
              spellCheck={false}
              type="email"
              required
              placeholder="Friend's email…"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
              }`}
            />
            {error && (
              <CircleAlert
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                aria-hidden="true"
              />
            )}
          </div>
          <button
            type="submit"
            disabled={busy}
            aria-label="Send friend request"
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
          >
            <UserPlus size={16} aria-hidden="true" />
            Add
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
        {message && <p className="mt-2 text-sm text-green-700">{message}</p>}
        <div className="mt-4 h-px bg-neutral-100" />
        <button
          type="button"
          onClick={onCopyInvite}
          disabled={inviteBusy}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
        >
          <Link2 size={15} aria-hidden="true" />
          {inviteBusy ? 'Creating…' : 'Copy invite link'}
        </button>
      </div>

      {/* Friends list as cards */}
      <div className="mt-8">
        <h2 className="text-sm font-semibold text-neutral-500">
          Friends
        </h2>
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
        {friendsLoading ? (
          <ul className="space-y-4">
            <li className="border-t border-neutral-100 first:border-t-0 py-4">
              <Skeleton className="shrink-0" width="40px" height="40px" radius="full" />
              <div className="ml-3 space-y-2">
                <Skeleton width="55%" height="20px" radius="sm" />
                <Skeleton width="75%" height="16px" radius="sm" />
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Skeleton width="35%" height="16px" radius="sm" />
                <Skeleton width="20%" height="20px" radius="full" />
              </div>
            </li>
            <li className="border-t border-neutral-100 py-4">
              <Skeleton className="shrink-0" width="40px" height="40px" radius="full" />
              <div className="ml-3 space-y-2">
                <Skeleton width="55%" height="20px" radius="sm" />
                <Skeleton width="75%" height="16px" radius="sm" />
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Skeleton width="35%" height="16px" radius="sm" />
                <Skeleton width="20%" height="20px" radius="full" />
              </div>
            </li>
            <li className="border-t border-neutral-100 py-4">
              <Skeleton className="shrink-0" width="40px" height="40px" radius="full" />
              <div className="ml-3 space-y-2">
                <Skeleton width="55%" height="20px" radius="sm" />
                <Skeleton width="75%" height="16px" radius="sm" />
              </div>
              <div className="mt-1 flex items-center gap-2">
                <Skeleton width="35%" height="16px" radius="sm" />
                <Skeleton width="20%" height="20px" radius="full" />
              </div>
            </li>
          </ul>
        ) : friends.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <EmptyState
              icon={Users}
              accent
              title="No friends yet"
              hint="Search by email above to send a request."
            />
          </div>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {friends.map((f) => (
              <li key={f.id}>
                <Link
                  to={`/friends/${f.id}`}
                  className="block transition-shadow hover:shadow-card-hover"
                >
                  <div className="flex items-center gap-3 px-4 py-3.5">
                    <Avatar name={f.friend.name} size="md" ariaLabel={f.friend.name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {f.friend.name}
                      </p>
                      <p className="truncate text-xs text-neutral-500">
                        {f.friend.email}
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-1">
                      {balanceChip(f)}
                      <ArrowRight
                        size={14}
                        aria-hidden="true"
                        className="ml-1 text-neutral-400"
                      />
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
