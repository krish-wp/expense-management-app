import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { api, formatPaise, type AppNotification, ApiError } from '../api'
import { useAuth } from '../auth'
import { EmptyState } from './EmptyState'
import { Spinner } from './Spinner'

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

function targetFor(n: AppNotification): string {
  if (n.type === 'FRIEND_REQUEST') return '/friends/requests'
  return n.friendshipId ? `/friends/${n.friendshipId}` : '/'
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

function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 404:
        return 'Notification not found.'
      case 503:
        return 'Server temporarily unavailable. Try again later.'
      default:
        return 'Something went wrong. We\'ve been notified.'
    }
  }
  if (err instanceof TypeError) {
    return "Can't reach server. Check your connection."
  }
  return 'Something went wrong. We\'ve been notified.'
}

export function NotificationBell() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState(0)
  const [items, setItems] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [readErrors, setReadErrors] = useState<Record<string, string>>({})
  const [pollStale, setPollStale] = useState(false)

  useEffect(() => {
    if (!user) return
    let cancelled = false
    const load = () => {
      api
        .unreadNotificationCount()
        .then(({ count }) => {
          if (!cancelled) {
            setCount(count)
            setPollStale(false)
          }
        })
        .catch(() => {
          if (!cancelled) {
            console.warn('Notification unread-count poll failed')
            setPollStale(true)
          }
        })
    }
    load()
    const timer = window.setInterval(load, 30_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [user])

  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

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
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  const toggle = useCallback(async () => {
    if (open) {
      setOpen(false)
      return
    }
    setOpen(true)
    await loadItems()
  }, [open, loadItems])

  const onItemClick = useCallback(
    async (n: AppNotification) => {
      setOpen(false)
      if (n.read) {
        navigate(targetFor(n))
        return
      }
      try {
        await api.markNotificationRead(n.id)
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
        )
        setCount((c) => Math.max(0, c - 1))
        setReadErrors((prev) => {
          const next = { ...prev }
          delete next[n.id]
          return next
        })
        navigate(targetFor(n))
      } catch (err) {
        setReadErrors((prev) => ({ ...prev, [n.id]: errorMessage(err) }))
      }
    },
    [navigate],
  )

  const onRetryRead = useCallback(
    async (n: AppNotification) => {
      try {
        await api.markNotificationRead(n.id)
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)),
        )
        setCount((c) => Math.max(0, c - 1))
        setReadErrors((prev) => {
          const next = { ...prev }
          delete next[n.id]
          return next
        })
        navigate(targetFor(n))
      } catch (err) {
        setReadErrors((prev) => ({ ...prev, [n.id]: errorMessage(err) }))
      }
    },
    [navigate],
  )

  const onMarkAll = useCallback(async () => {
    try {
      await api.markAllNotificationsRead()
      setItems((prev) => prev.map((x) => ({ ...x, read: true })))
      setCount(0)
    } catch (err) {
      setError(errorMessage(err))
    }
  }, [])

  if (!user) return null

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={
          count > 0
            ? `Notifications, ${count} unread${pollStale ? ' (count may be stale)' : ''}`
            : 'Notifications'
        }
        aria-expanded={open}
        className="relative rounded-xl border border-[#e5e3db] bg-[#fffefa] p-2 text-[#59604f] hover:bg-[#f3f2eb] hover:text-[#20231d] transition-colors"
      >
        <Bell size={16} aria-hidden="true" />
        {count > 0 && (
          <span
            className={`absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold text-white ${
              pollStale ? 'bg-neutral-400' : 'bg-[#526832]'
            }`}
            title={pollStale ? 'Unread count may be stale' : undefined}
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-[1.25rem] border border-[#e5e3db] bg-[#fffefa] shadow-card"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#eeece5] px-4 py-3">
            <h2 className="section-heading">Notifications</h2>
            {count > 0 && (
              <button
                type="button"
                onClick={onMarkAll}
                className="flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#405424] hover:bg-[#edf6da] active:scale-[.98] transition"
              >
                <CheckCheck size={14} aria-hidden="true" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <Spinner label="Loading notifications…" />
            ) : error ? (
              <div className="px-4 py-6 text-center">
                <p className="text-sm text-red-700">{error}</p>
                <button
                  type="button"
                  onClick={loadItems}
                  className="mt-3 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#405424] hover:bg-[#edf6da] active:scale-[.98] transition"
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
              <ul className="divide-y divide-[#eeece5]">
                {items.map((n) => {
                  const readErr = readErrors[n.id]
                  if (readErr) {
                    return (
                      <li key={n.id}>
                        <div
                          className="flex w-full items-start gap-3 px-4 py-3 text-left"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm text-red-700">
                              {readErr}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRetryRead(n)}
                              className="mt-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#405424] hover:bg-[#edf6da] active:scale-[.98] transition"
                            >
                              Retry
                            </button>
                          </span>
                        </div>
                      </li>
                    )
                  }
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => onItemClick(n)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#f8f7f1] ${
                          n.read ? '' : 'bg-[#f3f6e8]'
                        }`}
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
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
