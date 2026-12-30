import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, Inbox, Send } from 'lucide-react'
import { api, type Friendship } from '../api'
import { useAuth } from '../auth'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { Avatar } from '../components/Avatar'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'
import { Spinner } from '../components/Spinner'
import { useToast } from '../components/Toast'

function RequestRowSkeleton() {
  return (
    <li
      className="border-t border-[#eeece5] px-4 py-4 first:border-t-0"
      aria-hidden="true"
    >
      <div className="flex items-center gap-3">
        <Skeleton className="shrink-0" width="40px" height="40px" radius="full" />
        <div className="flex-1 space-y-2">
          <Skeleton width="55%" height="16px" />
          <Skeleton width="75%" height="12px" />
        </div>
        <Skeleton width="72px" height="30px" radius="sm" />
      </div>
    </li>
  )
}

export function Requests() {
  const { user, loading } = useAuth()
  const { showToast } = useToast()
  const [items, setItems] = useState<Friendship[]>([])
  const [itemsLoading, setItemsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmingCancelId, setConfirmingCancelId] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { friendships } = await api.listFriendships('PENDING', true)
    setItems(friendships)
  }, [])

  // Timestamp of our last accept/reject; a background refresh that started
  // before it holds a pre-mutation snapshot and must be discarded.
  const mutationStampRef = useRef(0)

  // Background freshness: new incoming requests appear without a manual
  // refresh. Silent — never toggles spinners or toasts.
  const refresh = useCallback(() => {
    if (!user) return
    const startedAt = Date.now()
    void api
      .listFriendships('PENDING', true)
      .then(({ friendships }) => {
        if (startedAt < mutationStampRef.current) return
        setItems(friendships)
      })
      .catch(() => {
        // Background refresh — ignore transient failures silently.
      })
  }, [user])
  useAutoRefresh(refresh)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    setItemsLoading(true)
    setError(null)
    load()
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load')
      })
      .finally(() => {
        if (!cancelled) setItemsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [user, load])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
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
      mutationStampRef.current = Date.now()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancel(id: string) {
    setError(null)
    setCancellingId(id)
    const previous = items
    // Optimistically remove the row so the UI feels instant; restored if the
    // request fails so nothing is lost on a network error.
    setItems((prev) => prev.filter((f) => f.id !== id))
    try {
      await api.cancelFriendRequest(id)
      mutationStampRef.current = Date.now()
      showToast('success', 'Request cancelled')
    } catch (err) {
      mutationStampRef.current = Date.now()
      setItems(previous)
      await load().catch(() => {})
      setError(err instanceof Error ? err.message : 'Failed to cancel')
      showToast('error', err instanceof Error ? err.message : 'Failed to cancel')
    } finally {
      setCancellingId(null)
      setConfirmingCancelId(null)
    }
  }

  const incoming = items.filter((f) => f.direction === 'incoming')
  const outgoing = items.filter((f) => f.direction === 'outgoing')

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

      <header className="mb-7">
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
          Your circle
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.045em] text-[#20231d] sm:text-4xl">
          Friend requests
        </h1>
        <p className="mt-2 text-sm text-[#73766d]">
          Accept a connection to start sharing a ledger.
        </p>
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
              load()
                .catch((err) =>
                  setError(err instanceof Error ? err.message : 'Failed to load'),
                )
                .finally(() => setItemsLoading(false))
            }}
            className="shrink-0 rounded-lg bg-[#8e4236] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#75362d] active:scale-[.98] transition"
          >
            Try again
          </button>
        </div>
      )}

      <section className="mt-6">
        <h2 className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
          Incoming requests
        </h2>
        <ul className="mt-3 overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          {itemsLoading ? (
            <>
              <RequestRowSkeleton />
              <RequestRowSkeleton />
            </>
          ) : incoming.length === 0 ? (
            <li>
              <EmptyState
                icon={Inbox}
                title="No incoming requests"
                hint="When someone finds you by email, the request shows up here."
              />
            </li>
          ) : (
            incoming.map((f) => (
            <li
              key={f.id}
              className="flex flex-col gap-3 border-t border-[#eeece5] px-4 py-4 first:border-t-0 hover:bg-[#f8f7f1] transition-colors sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={f.friend.name} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{f.friend.name}</p>
                  <p className="truncate text-xs text-neutral-500">
                    {f.friend.email}
                  </p>
                </div>
              </div>
              <div className="flex w-full shrink-0 justify-end gap-2 sm:w-auto">
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => respond(f.id, 'accept')}
                  className="min-h-11 rounded-xl bg-[#526832] px-4 py-2 text-xs font-bold text-white hover:bg-[#405424] active:scale-[0.97] disabled:opacity-50 transition"
                >
                  {busyId === f.id ? 'Accepting…' : 'Accept'}
                </button>
                <button
                  type="button"
                  disabled={busyId === f.id}
                  onClick={() => respond(f.id, 'reject')}
                  className="min-h-11 rounded-xl border border-[#d9d9d1] bg-white px-4 py-2 text-xs font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[0.97] disabled:opacity-50 transition"
                >
                  Reject
                </button>
              </div>
            </li>
            ))
          )}
        </ul>
      </section>

      <section className="mt-6">
        <h2 className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
          Sent requests
        </h2>
        <ul className="mt-3 overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          {itemsLoading ? (
            <>
              <RequestRowSkeleton />
              <RequestRowSkeleton />
            </>
          ) : outgoing.length === 0 ? (
            <li>
              <EmptyState
                icon={Send}
                title="No sent requests"
                hint="Requests you send will show up here until answered."
              />
            </li>
          ) : (
            outgoing.map((f) => {
              const isConfirming = confirmingCancelId === f.id
              const isBusy = cancellingId === f.id
              return (
              <li
                key={f.id}
                className="flex flex-col gap-3 border-t border-[#eeece5] px-4 py-4 first:border-t-0 hover:bg-[#f8f7f1] transition-colors sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={f.friend.name} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#20231d]">{f.friend.name}</p>
                    <p className="truncate text-xs text-[#73766d]">{f.friend.email}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[#f1f0e9] px-2.5 py-1 text-xs font-semibold text-[#73766d]">
                    Pending
                  </span>
                </div>
                <div className="flex w-full flex-col items-stretch gap-1.5 sm:ml-auto sm:w-auto sm:items-end">
                  {isConfirming ? (
                    <>
                      <p className="text-sm text-[#4c5145]">
                        Cancel request to {f.friend.name}? They won't be notified.
                      </p>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancel(f.id)}
                          className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
                          aria-label={`Cancel request to ${f.friend.name}`}
                        >
                          {isBusy ? 'Cancelling…' : 'Yes, cancel'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmingCancelId(null)}
                          className="rounded-xl border-0 bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f1f0e9] active:scale-[.98] disabled:opacity-50 transition"
                        >
                          Keep request
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmingCancelId(f.id)}
                      className="min-h-11 self-end rounded-xl px-3.5 py-2 text-xs font-semibold text-[#8e4236] hover:bg-[#8e4236]/10 active:scale-[0.97] disabled:opacity-50 transition"
                      aria-label={`Cancel request to ${f.friend.name}`}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </li>
              )
            })
          )}
        </ul>
      </section>
    </main>
  )
}
