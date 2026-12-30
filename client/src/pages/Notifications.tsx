import { Link, Navigate } from 'react-router-dom'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bell, CheckCheck, Trash2, X } from 'lucide-react'
import { api, formatPaise, type AppNotification } from '../api'
import { useAuth } from '../auth'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'

function messageFor(n: AppNotification): string {
  const { actor, data } = n
  switch (n.type) {
    case 'FRIEND_REQUEST':
      return `${actor.name} sent you a friend request`
    case 'FRIEND_ACCEPTED':
      return `${actor.name} accepted your friend request`
    case 'EXPENSE_ADDED': {
      const amount =
        typeof data?.amountPaise === 'number'
          ? ` — ${formatPaise(data.amountPaise)}`
          : ''
      return `${actor.name} added "${data?.title ?? 'an expense'}"${amount}`
    }
    case 'SETTLEMENT_RECORDED': {
      const amount =
        typeof data?.amountPaise === 'number'
          ? ` of ${formatPaise(data.amountPaise)}`
          : ''
      return `${actor.name} recorded a repayment${amount}`
    }
  }
}

function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function Notifications() {
  const { user } = useAuth()
  const [items, setItems] = useState<AppNotification[]>([])
  const [count, setCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  // Failures of per-row/per-header actions (mark read, mark all) — kept
  // separate from `error` so one failed tap can never blank the whole list.
  const [actionError, setActionError] = useState<string | null>(null)

  const loadItems = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, unread] = await Promise.all([
        api.listNotifications(),
        api.unreadNotificationCount(),
      ])
      setItems(list.notifications)
      setCount(unread.count)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadItems()
  }, [loadItems])

  // Timestamp of our last read/delete; a background refresh that started
  // before it holds a pre-mutation snapshot and must be discarded.
  const mutationStampRef = useRef(0)

  // Background freshness: notifications from the other device appear
  // without a manual refresh. Silent — never toggles spinners or toasts.
  const refresh = useCallback(() => {
    if (!user) return
    const startedAt = Date.now()
    void Promise.allSettled([
      api.listNotifications(),
      api.unreadNotificationCount(),
    ]).then(([list, unread]) => {
      if (startedAt < mutationStampRef.current) return
      if (list.status === 'fulfilled') setItems(list.value.notifications)
      if (unread.status === 'fulfilled') setCount(unread.value.count)
    })
  }, [user])
  useAutoRefresh(refresh)

  const onMarkAll = useCallback(async () => {
    setActionError(null)
    try {
      await api.markAllNotificationsRead()
      mutationStampRef.current = Date.now()
      setItems((prev) => prev.map((x) => ({ ...x, read: true })))
      setCount(0)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to mark all read')
    }
  }, [])

  const onDelete = useCallback(
    async (n: AppNotification) => {
      if (deletingId === n.id) {
        try {
          await api.deleteNotification(n.id)
          mutationStampRef.current = Date.now()
          setItems((prev) => prev.filter((x) => x.id !== n.id))
          setCount((c) => Math.max(0, c - 1))
          setDeletingId(null)
          setDeleteError(null)
        } catch (err) {
          setDeleteError(err instanceof Error ? err.message : 'Failed to delete notification')
          setDeletingId(null)
        }
        return
      }
      setDeletingId(n.id)
      setDeleteError(null)
    },
    [deletingId],
  )

  const onCancelDelete = useCallback(() => {
    setDeletingId(null)
    setDeleteError(null)
  }, [])

  const onMarkRead = useCallback(
    async (n: AppNotification) => {
      if (n.read) return
      setActionError(null)
      try {
        await api.markNotificationRead(n.id)
        mutationStampRef.current = Date.now()
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
        )
        setCount((c) => Math.max(0, c - 1))
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Failed to mark read')
      }
    },
    [],
  )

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
            Your updates
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.045em] text-[#20231d] sm:text-4xl">
            Notifications
          </h1>
          <p className="mt-2 text-sm text-[#73766d]">
            A quiet place for everything happening in your circle.
          </p>
        </div>
        {count > 0 && (
          <button
            type="button"
            onClick={onMarkAll}
            className="flex w-fit items-center gap-1.5 rounded-xl border border-[#e5e3db] bg-[#fffefa] px-3.5 py-2.5 text-xs font-semibold text-[#405424] hover:bg-[#526832]/10 active:scale-[.98] transition"
          >
            <CheckCheck size={14} aria-hidden="true" />
            Mark all read
          </button>
        )}
      </header>

      {actionError && (
        <div
          className="mb-4 flex items-start justify-between gap-3 rounded-xl border-0 bg-[#8e4236]/10 px-4 py-3"
          role="alert"
        >
          <p className="text-sm text-[#8e4236]">{actionError}</p>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Dismiss error"
            className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[#8e4236] transition hover:bg-[#f5d9d3] active:scale-[.98]"
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

      {loading ? (
        <ul
          className="divide-y divide-[#eeece5] overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]"
          aria-hidden="true"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="flex items-start gap-3 px-4 py-4 sm:px-5">
              <Skeleton className="mt-1.5 shrink-0" width="8px" height="8px" radius="full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton width="78%" height="15px" radius="sm" />
                <Skeleton width="36%" height="12px" radius="sm" />
              </div>
              <Skeleton className="shrink-0" width="28px" height="28px" radius="lg" />
            </li>
          ))}
        </ul>
      ) : error ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] px-4 py-7 text-center">
          <p className="text-sm text-[#8e4236]" role="alert">{error}</p>
          <button
            type="button"
            onClick={loadItems}
            className="mt-3 rounded-xl bg-[#526832] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#405424] active:scale-[.98] transition"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <EmptyState
            icon={Bell}
            accent
            title="Nothing new"
            hint="Activity from your friends will appear here."
          />
        </div>
      ) : (
        <ul className="overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] divide-y divide-[#eeece5]">
          {items.map((n) => {
            const confirming = deletingId === n.id
            return (
              <li
                key={n.id}
                className={`px-4 py-4 sm:px-5 flex items-start gap-3 transition-colors hover:bg-[#f8f7f1] ${
                  confirming || n.read ? '' : 'bg-[#f4f7eb]'
                }`}
              >
                {confirming ? (
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-red-700">
                      Delete this notification?
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => onDelete(n)}
                        className="rounded-xl bg-[#8e4236] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#75362d] active:scale-[.98] transition"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={onCancelDelete}
                        className="rounded-xl border border-[#d9d9d1] bg-white px-3.5 py-2 text-xs font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition"
                      >
                        Cancel
                      </button>
                    </div>
                    {deleteError && (
                      <p className="mt-2 text-xs text-red-700">{deleteError}</p>
                    )}
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onMarkRead(n)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                          n.read ? 'bg-transparent' : 'bg-[#526832]'
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm ${
                            n.read
                              ? 'text-[#59604f]'
                              : 'font-semibold text-[#20231d]'
                          }`}
                        >
                          {messageFor(n)}
                        </span>
                        <span className="mt-1 block text-xs text-[#85877e] tabular-nums">
                          {shortDateTime(n.createdAt)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(n)}
                      className="shrink-0 rounded-lg p-1.5 text-[#aaa99f] hover:text-[#59604f] hover:bg-[#f1f0e9] active:scale-[.98] transition"
                      aria-label="Delete notification"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
