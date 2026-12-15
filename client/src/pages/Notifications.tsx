import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck, Trash2 } from 'lucide-react'
import { api, formatPaise, type AppNotification } from '../api'
import { useAuth } from '../auth'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { EmptyState } from '../components/EmptyState'
import { Spinner } from '../components/Spinner'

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
    try {
      await api.markAllNotificationsRead()
      mutationStampRef.current = Date.now()
      setItems((prev) => prev.map((x) => ({ ...x, read: true })))
      setCount(0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark all read')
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
      try {
        await api.markNotificationRead(n.id)
        mutationStampRef.current = Date.now()
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
        )
        setCount((c) => Math.max(0, c - 1))
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to mark read')
      }
    },
    [],
  )

  if (!user) return null

  return (
    <div className="mx-auto w-full max-w-xl px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
        <h2 className="section-heading">Notifications</h2>
        {count > 0 && (
          <button
            type="button"
            onClick={onMarkAll}
            className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 active:scale-[.98] transition"
          >
            <CheckCheck size={14} aria-hidden="true" />
            Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="mt-8 flex items-center justify-center min-h-[200px]">
          <Spinner label="Loading notifications…" />
        </div>
      ) : error ? (
        <div className="mt-8 px-4 py-6 text-center rounded-xl border border-neutral-200 bg-white shadow-card">
          <p className="text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={loadItems}
            className="mt-3 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 active:scale-[.98] transition"
          >
            Try again
          </button>
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          hint="Activity from your friends will appear here."
        />
      ) : (
        <ul className="mt-4 rounded-xl border border-neutral-200 bg-white shadow-card overflow-hidden divide-y divide-neutral-100">
          {items.map((n) => {
            const confirming = deletingId === n.id
            return (
              <li
                key={n.id}
                className={`px-4 py-2.5 sm:py-3 flex items-start gap-3 transition-colors hover:bg-neutral-50 ${
                  confirming || n.read ? '' : 'bg-indigo-50'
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
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[.98] transition"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={onCancelDelete}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-neutral-50 active:scale-[.98] transition"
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
                          n.read ? 'bg-transparent' : 'bg-indigo-600'
                        }`}
                      />
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-sm ${
                            n.read
                              ? 'text-neutral-700'
                              : 'font-semibold text-neutral-900'
                          }`}
                        >
                          {messageFor(n)}
                        </span>
                        <span className="mt-0.5 block text-xs text-neutral-500 tabular-nums">
                          {shortDateTime(n.createdAt)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(n)}
                      className="shrink-0 rounded-lg p-1.5 text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 active:scale-[.98] transition"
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
    </div>
  )
}
