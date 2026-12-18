import { useState, useEffect } from "react"
import { AdminLayout } from "./Layout"
import { api } from "../../api"
import { AdminTable, AdminTh, AdminId, AdminBadge } from "../../components/admin/AdminTable"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { AdminConfirm } from "../../components/admin/AdminConfirm"
import { EmptyState } from "../../components/EmptyState"
import { Skeleton } from "../../components/Skeleton"
import { useToast } from "../../components/Toast"
import { UserRound } from "lucide-react"

type Friendship = {
  id: string
  user1Name: string
  user2Name: string
  status: string
  expenseCount: number
  settlementCount: number
}

export function AdminFriendships() {
  const [friendships, setFriendships] = useState<Friendship[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Friendship | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const { showToast } = useToast()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetFriendships(undefined, 50)
        if (!cancelled) {
          setFriendships(res.friendships)
          setNextCursor(res.nextCursor)
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load friendships")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await api.adminDeleteFriendship(confirmDelete.id)
      setFriendships((prev) => prev.filter((x) => x.id !== confirmDelete.id))
      setConfirmDelete(null)
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Action failed")
      setConfirmDelete(null)
    }
  }

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await api.adminGetFriendships(nextCursor, 50)
      setFriendships((prev) => [...prev, ...res.friendships])
      setNextCursor(res.nextCursor)
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Friendship management" title="All friendships" />
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="w-20 h-4" />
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
        <AdminPageHeader eyebrow="Friendship management" title="All friendships" />
        <div className="rounded-[1.5rem] border border-[#fecaca] bg-[#fef2f2] p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load friendships</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  const statusVariant = (s: string) =>
    s === "ACCEPTED" ? "positive" : s === "PENDING" ? "negative" : "neutral"

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="Friendship management"
        title="All friendships"
        description="Manage all two-person connections across YUNO."
      />

      {friendships.length === 0 ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <EmptyState
            icon={UserRound}
            title="No friendships yet"
            hint="Friendships will appear here when users connect."
          />
        </div>
      ) : (
        <>
        <AdminTable minWidth="720px" label="Friendships list">
          <thead>
            <tr>
              <AdminTh>ID</AdminTh>
              <AdminTh>User 1</AdminTh>
              <AdminTh>User 2</AdminTh>
              <AdminTh>Status</AdminTh>
              <AdminTh align="right">Expenses</AdminTh>
              <AdminTh align="right">Settlements</AdminTh>
              <AdminTh>Actions</AdminTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {friendships.map((f) => (
              <tr key={f.id} className="hover:bg-[#f8f7f1] transition-colors">
                <td className="px-4 py-3">
                  <AdminId id={f.id} />
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{f.user1Name}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{f.user2Name}</span>
                </td>
                <td className="px-4 py-3">
                  <AdminBadge variant={statusVariant(f.status)}>{f.status}</AdminBadge>
                </td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#59604f] text-right">
                  {f.expenseCount}
                </td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#59604f] text-right">
                  {f.settlementCount}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setConfirmDelete(f)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#8e4236] hover:bg-[#fae8e4] active:scale-[.98] transition"
                  >
                    Delete
                  </button>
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

      <AdminConfirm
        open={confirmDelete !== null}
        title="Delete friendship"
        description={
          confirmDelete
            ? `Delete the friendship between ${confirmDelete.user1Name} and ${confirmDelete.user2Name}? This will also remove all their expenses and settlements.`
            : ""
        }
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </AdminLayout>
  )
}
