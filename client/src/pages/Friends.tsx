import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, UserPlus, Users } from 'lucide-react'
import { api, formatPaise, type Balance, type Friendship } from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'
import { Spinner } from '../components/Spinner'
import { useFriendshipEvents } from '../hooks/useFriendshipEvents'

export function Friends() {
  const { user, loading } = useAuth()
  const [items, setItems] = useState<Friendship[]>([])
  const [balances, setBalances] = useState<Map<string, Balance>>(new Map())
  const [itemsLoading, setItemsLoading] = useState(true)
  const [balancesLoading, setBalancesLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadAll = useCallback(async () => {
    const [accepted, allBalances] = await Promise.all([
      api.listFriendships('ACCEPTED', true),
      api.getAllBalances(true),
    ])
    setItems(accepted.friendships)
    setBalances(
      new Map(allBalances.balances.map((b) => [b.friendshipId, b])),
    )
    setItemsLoading(false)
    setBalancesLoading(false)
    setError(null)
  }, [])

  const refreshFriends = useCallback(() => {
    loadAll().catch(() => {})
  }, [loadAll])

  useFriendshipEvents(user ? null : undefined, refreshFriends)

  useEffect(() => {
    if (!user) return
    loadAll().catch((err: unknown) => {
      setItemsLoading(false)
      setBalancesLoading(false)
      setError(err instanceof Error ? err.message : 'Failed to load friends')
    })
  }, [user, loadAll])

  const friendWithBalance = useMemo(() => {
    return items.map((f) => {
      const b = balances.get(f.id)
      return {
        ...f,
        netPaise: b?.netPaise ?? 0,
        pendingToPayPaise: b?.pendingToPayPaise ?? 0,
        pendingToGetPaise: b?.pendingToGetPaise ?? 0,
      }
    })
  }, [items, balances])

  const sortedItems = useMemo(() => {
    return [...friendWithBalance].sort((a, b) => {
      const aTime = new Date(a.updatedAt).getTime()
      const bTime = new Date(b.updatedAt).getTime()
      return bTime - aTime
    })
  }, [friendWithBalance])

  function balanceChip(f: Friendship & { netPaise: number }) {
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

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <Spinner />
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <Link
        to="/"
        aria-label="Back to home"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d] touch-active"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Home
      </Link>

      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
            Your circle
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.045em] text-[#20231d] sm:text-4xl">
            Friends
          </h1>
          <p className="mt-2 text-sm text-[#73766d]">
            Accept a connection to start sharing a ledger.
          </p>
        </div>
      </header>

      {error && (
        <div
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#8e4236]/20 bg-[#8e4236]/10 px-4 py-3 text-sm text-[#8e4236]"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setError(null)
              setItemsLoading(true)
              setBalancesLoading(true)
              loadAll().catch((err: unknown) => {
                setItemsLoading(false)
                setBalancesLoading(false)
                setError(err instanceof Error ? err.message : 'Failed to load friends')
              })
            }}
            className="shrink-0 rounded-lg bg-[#8e4236] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#75362d] active:scale-[.98] transition"
          >
            Try again
          </button>
        </div>
      )}

      {itemsLoading || balancesLoading ? (
        <ul
          className="divide-y divide-[#eeece5] overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]"
          aria-hidden="true"
        >
          {Array.from({ length: 5 }).map((_, i) => (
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
      ) : items.length === 0 ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-7">
          <EmptyState
            icon={Users}
            accent
            title="Your circle starts here"
            hint="Add a friend to start splitting expenses and settling up."
            action={
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] transition touch-active"
              >
                <UserPlus size={16} aria-hidden="true" />
                Add a friend
              </Link>
            }
          />
        </div>
      ) : (
        <ul className="divide-y divide-[#eeece5] overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          {sortedItems.map((f) => {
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
    </main>
  )
}
