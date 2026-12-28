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
import { api, ApiError, formatPaise, PUBLIC_ORIGIN, type Balance, type Friendship } from '../api'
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
  const [balancesError, setBalancesError] = useState(false)
  const [notFound, setNotFound] = useState(false)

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
      setBalancesError(false)
    } catch (err) {
      setBalancesError(true)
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
      setBalancesError(false)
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
      <main className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:py-6 lg:px-8">
        <div className="space-y-6">
          <Skeleton width="30%" height="32px" radius="md" />
          <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
            <div className="space-y-5 rounded-[1.75rem] border border-[#272a25] bg-[#1d201b] p-5 sm:p-7 lg:col-span-7 lg:p-8">
              <Skeleton className="!bg-white/15" width="28%" height="14px" />
              <Skeleton className="!bg-white/15" width="60%" height="60px" radius="md" />
              <Skeleton className="!bg-white/15" width="100%" height="54px" radius="md" />
            </div>
            <Skeleton className="rounded-[1.75rem] lg:col-span-5" width="100%" height="280px" radius="lg" />
          </div>
          <Skeleton className="rounded-[1.5rem]" width="100%" height="240px" radius="lg" />
        </div>
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setNotFound(false)
    setBusy(true)
    try {
      await api.sendFriendRequest(email)
      setEmail('')
      setMessage('Request sent')
      await loadFriends()
      await loadBalances()
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true)
      } else {
        setError(err instanceof Error ? err.message : 'Request failed')
      }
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

  function focusFriendEmail() {
    const input = document.getElementById('friend-email')
    if (!input) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    input.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
    input.focus({ preventScroll: true })
  }

  function balanceChip(f: Friendship) {
    if (balancesLoading) {
      return <Skeleton width="76px" height="24px" radius="full" />
    }
    if (balancesError) {
      // The hero shows the error + retry; never claim "Settled" from missing data.
      return null
    }
    const b = balances.get(f.id)
    if (!b || b.netPaise === 0) {
      return (
        <span className="rounded-full bg-[#f1f0e9] px-3 py-1 text-xs font-semibold text-[#73766d] whitespace-nowrap">
          Settled
        </span>
      )
    }
    if (b.netPaise > 0) {
      return (
        <span className="rounded-full bg-[#526832]/10 px-3 py-1 text-xs font-semibold text-[#405424] tabular-nums whitespace-nowrap">
          Owed {formatPaise(b.netPaise)}
        </span>
      )
    }
    return (
      <span className="rounded-full bg-[#8e4236]/10 px-3 py-1 text-xs font-semibold text-[#8e4236] tabular-nums whitespace-nowrap">
        You owe {formatPaise(-b.netPaise)}
      </span>
    )
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:py-6 lg:px-8">
      <header className="mb-6 sm:mb-8">
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
          Your shared ledger
        </p>
        <div className="mt-2 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-3xl font-semibold tracking-[-0.045em] text-[#20231d] sm:text-4xl">
            Good to see you, {user.name}
          </h1>
          <p className="text-sm text-[#73766d]">
            A clear view of what you share.
          </p>
        </div>
      </header>

      <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
      <section
        aria-label="Your net balance"
        className="overflow-hidden rounded-[1.75rem] border border-[#272a25] bg-[#1d201b] p-5 text-white sm:p-7 lg:col-span-7 lg:p-8"
      >
        {balancesLoading ? (
          <div className="space-y-5">
            <Skeleton className="!bg-white/15" width="28%" height="14px" />
            <Skeleton className="!bg-white/15" width="60%" height="60px" radius="md" />
            <div className="grid grid-cols-2 gap-6 border-t border-white/15 pt-5">
              <Skeleton className="!bg-white/15" width="70%" height="34px" radius="md" />
              <Skeleton className="!bg-white/15" width="70%" height="34px" radius="md" />
            </div>
          </div>
        ) : balancesError ? (
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white/55">
              Net position
            </p>
            <div className="mt-8">
              <p className="text-sm font-medium text-[#f2a99c]">
                Couldn&apos;t load your balance
              </p>
              <p className="mt-2 text-sm text-white/60">
                Check your connection and try again.
              </p>
              <button
                type="button"
                onClick={() => void loadBalances()}
                className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#405424] active:scale-[.98]"
              >
                Try again
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white/55">
                Net position
              </p>
              {!friendsLoading && (
                <span className="rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-white/70 tabular-nums">
                  {friends.length} {friends.length === 1 ? 'friend' : 'friends'}
                </span>
              )}
            </div>
            <div className="mt-8 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={`text-sm font-medium ${
                    netPaise > 0
                      ? 'text-[#d7ef91]'
                      : netPaise < 0
                        ? 'text-[#f2a99c]'
                        : 'text-white/60'
                  }`}
                >
                  {netPaise > 0
                    ? 'You are owed'
                    : netPaise < 0
                      ? 'You owe'
                      : 'All settled'}
                </p>
                <p className="mt-1 whitespace-nowrap font-display text-4xl font-semibold tracking-[-0.06em] tabular-nums sm:text-6xl lg:text-7xl">
                  {formatPaise(netDisplay)}
                </p>
              </div>
              <span
                className={`mb-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  netPaise > 0
                    ? 'bg-[#d7ef91] text-[#1d201b]'
                    : netPaise < 0
                      ? 'bg-[#f2a99c] text-[#1d201b]'
                      : 'bg-white/10 text-white/70'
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
            <div className="mt-8 grid grid-cols-2 gap-6 border-t border-white/15 pt-5">
              <div>
                <p className="text-xs font-medium text-white/50">To collect</p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-[#d7ef91]">
                  {formatPaise(totals.get)}
                </p>
              </div>
              <div className="border-l border-white/15 pl-5">
                <p className="text-xs font-medium text-white/50">To pay</p>
                <p className="mt-1 text-xl font-semibold tracking-tight tabular-nums text-[#f2a99c]">
                  {formatPaise(totals.pay)}
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="rounded-[1.75rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-6 lg:col-span-5 lg:p-7">
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
          Bring someone in
        </p>
        <h2 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-[#20231d]">
          Keep a shared tab.
        </h2>
        <p className="mt-1 text-sm leading-6 text-[#73766d]">
          Add a friend by email or send them an invite.
        </p>

        <form onSubmit={onAdd} className="mt-5 flex flex-col sm:flex-row gap-3">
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
              placeholder="Email address"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setNotFound(false)
              }}
              className={`w-full rounded-xl border bg-white px-3.5 py-3 text-sm text-[#20231d] placeholder:text-[#989990] ${
                error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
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
            className="w-full sm:w-auto flex items-center gap-1.5 rounded-xl bg-[#526832] px-4 py-3 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50"
          >
            <UserPlus size={16} aria-hidden="true" />
            Add
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
        {notFound && (
          <p className="mt-2 text-sm text-[#8e4236]" role="alert">
            They&apos;re not on YUNO yet —{' '}
            <button
              type="button"
              onClick={onCopyInvite}
              disabled={inviteBusy}
              className="font-semibold underline underline-offset-2 hover:text-[#75362d] disabled:opacity-50"
            >
              {inviteBusy ? 'Preparing invite…' : 'send them an invite link'}
            </button>
          </p>
        )}
        {message && (
          <p className="mt-2 text-sm font-medium text-[#405424]" role="status">
            {message}
          </p>
        )}
        <div className="mt-4 border-t border-[#e9e7df] pt-3">
          <button
            type="button"
            onClick={onCopyInvite}
            disabled={inviteBusy}
            className="flex w-full items-center justify-between rounded-lg py-2 text-sm font-semibold text-[#4c5145] hover:text-[#20231d] disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <Link2 size={15} aria-hidden="true" />
              {inviteBusy ? 'Preparing invite…' : 'Copy invite link'}
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </section>
      </div>

      <section className="mt-9 sm:mt-11" aria-labelledby="frequent-friends-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
              Frequent friends
            </p>
            <h2
              id="frequent-friends-heading"
              className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#20231d]"
            >
              Frequent friends
            </h2>
          </div>
          {!friendsLoading && friends.length > 0 && (
            <Link
              to="/friends"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-[#405424] hover:bg-[#f8f7f1] active:scale-[.98] transition"
            >
              View all <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
        <div className="overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          {friendsLoading ? (
            <ul className="divide-y divide-[#eeece5]" aria-hidden="true">
              {Array.from({ length: 3 }).map((_, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-4 sm:px-5">
                  <Skeleton className="shrink-0" width="40px" height="40px" radius="full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton width="42%" height="16px" radius="sm" />
                    <Skeleton width="62%" height="12px" radius="sm" />
                  </div>
                  <Skeleton className="shrink-0" width="76px" height="24px" radius="full" />
                </li>
              ))}
            </ul>
          ) : friends.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
              <EmptyState
                icon={Users}
                accent
                title="Your circle starts here"
                hint="Add a friend to start splitting expenses and settling up."
                action={
                  <button
                    type="button"
                    onClick={focusFriendEmail}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] transition touch-active"
                  >
                    <UserPlus size={16} aria-hidden="true" />
                    Add a friend
                  </button>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-[#eeece5]">
              {friends.slice(0, 5).map((f) => {
                return (
                  <li key={f.id}>
                    <Link
                      to={`/friends/${f.id}`}
                      className="group flex items-center gap-3 px-4 py-4 transition-colors hover:bg-[#f8f7f1] sm:px-5 touch-active"
                    >
                      <Avatar name={f.friend.name} size="md" ariaLabel={f.friend.name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#20231d]">
                          {f.friend.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#85877e]">
                          {f.friend.email}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {balanceChip(f)}
                        <ArrowRight
                          size={15}
                          aria-hidden="true"
                          className="text-[#aaa99f] transition-transform group-hover:translate-x-0.5 group-hover:text-[#20231d]"
                        />
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </section>
    </main>
  )
}
