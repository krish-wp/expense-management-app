import { useState, useEffect } from "react"
import { AdminLayout } from "./Layout"
import { api } from "../../api"
import { AdminTable, AdminTh, AdminId, AdminBadge, AdminDate } from "../../components/admin/AdminTable"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { EmptyState } from "../../components/EmptyState"
import { Skeleton } from "../../components/Skeleton"
import { Bell } from "lucide-react"

type Notification = {
  id: string
  userName: string
  actorName: string
  type: string
  readAt: string | null
  createdAt: string
}

export function AdminNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetNotifications(undefined, 50)
        if (!cancelled) {
          setNotifications(res.notifications)
          setNextCursor(res.nextCursor)
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load notifications")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await api.adminGetNotifications(nextCursor, 50)
      setNotifications((prev) => [...prev, ...res.notifications])
      setNextCursor(res.nextCursor)
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Notification management" title="All notifications" />
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="w-24 h-4" />
              <Skeleton className="flex-1 h-4" />
              <Skeleton className="w-16 h-4" />
            </div>
          ))}
        </div>
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Notification management" title="All notifications" />
        <div className="rounded-[1.5rem] border border-[#fecaca] bg-[#fef2f2] p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load notifications</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="Notification management"
        title="All notifications"
        description="View all system notifications across every user."
      />

      {notifications.length === 0 ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <EmptyState
            icon={Bell}
            title="No notifications yet"
            hint="Notifications will appear here when users interact."
          />
        </div>
      ) : (
        <>
        <AdminTable minWidth="700px" label="Notifications list">
          <thead>
            <tr>
              <AdminTh>User</AdminTh>
              <AdminTh>Actor</AdminTh>
              <AdminTh>Type</AdminTh>
              <AdminTh>Status</AdminTh>
              <AdminTh>Date</AdminTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {notifications.map((n) => (
              <tr key={n.id} className="hover:bg-[#f8f7f1] transition-colors">
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{n.userName}</span>
                  <div className="mt-0.5">
                    <AdminId id={n.id} />
                  </div>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{n.actorName}</td>
                <td className="px-4 py-3">
                  <span className="text-xs font-mono text-[#59604f]">{n.type}</span>
                </td>
                <td className="px-4 py-3">
                  <AdminBadge variant={n.readAt ? "positive" : "negative"}>
                    {n.readAt ? "Read" : "Unread"}
                  </AdminBadge>
                </td>
                <td className="px-4 py-3">
                  <AdminDate value={n.createdAt} />
                </td>
              </tr>
            ))}
          </tbody>
        </AdminTable>
        {nextCursor && (
          <div className="mt-4 flex justify-center">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="rounded-xl border border-[#d9d9d1] bg-white px-6 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </>
      )}
    </AdminLayout>
  )
}
