import { useState, useEffect } from "react"
import { AdminLayout } from "./Layout"
import { api, formatPaise } from "../../api"
import { AdminTable, AdminTh, AdminId, AdminBadge, AdminDate } from "../../components/admin/AdminTable"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { AdminConfirm } from "../../components/admin/AdminConfirm"
import { EmptyState } from "../../components/EmptyState"
import { Skeleton } from "../../components/Skeleton"
import { useToast } from "../../components/Toast"
import { Receipt } from "lucide-react"

type Expense = {
  id: string
  title: string
  amountPaise: number
  splitMode: string
  paidByName: string
  addedByName: string
  clearedAt: string | null
  createdAt: string
}

export function AdminExpenses() {
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const { showToast } = useToast()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetExpenses(undefined, 50)
        if (!cancelled) {
          setExpenses(res.expenses)
          setNextCursor(res.nextCursor)
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load expenses")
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
      await api.adminDeleteExpense(confirmDelete.id)
      setExpenses((prev) => prev.filter((x) => x.id !== confirmDelete.id))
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
      const res = await api.adminGetExpenses(nextCursor, 50)
      setExpenses((prev) => [...prev, ...res.expenses])
      setNextCursor(res.nextCursor)
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load more expenses")
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Expense management" title="All expenses" />
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="w-20 h-4" />
              <Skeleton className="flex-1 h-4" />
              <Skeleton className="w-20 h-4" />
            </div>
          ))}
        </div>
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Expense management" title="All expenses" />
        <div className="rounded-[1.5rem] border-0 bg-[#991b1b]/10 p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load expenses</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  const splitVariant = (m: string) =>
    m === "EQUAL" ? "positive" : m === "CUSTOM" ? "negative" : "neutral"

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="Expense management"
        title="All expenses"
        description="View and manage all expenses across every friendship."
      />

      {expenses.length === 0 ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <EmptyState
            icon={Receipt}
            title="No expenses yet"
            hint="Expenses will appear here when users add them."
          />
        </div>
      ) : (
        <>
        <AdminTable minWidth="860px" label="Expenses list">
          <thead>
            <tr>
              <AdminTh>Title</AdminTh>
              <AdminTh align="right">Amount</AdminTh>
              <AdminTh>Split</AdminTh>
              <AdminTh>Paid by</AdminTh>
              <AdminTh>Added by</AdminTh>
              <AdminTh>Status</AdminTh>
              <AdminTh>Date</AdminTh>
              <AdminTh>Actions</AdminTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {expenses.map((e) => (
              <tr key={e.id} className="hover:bg-[#f8f7f1] transition-colors">
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{e.title}</span>
                  <div className="mt-0.5">
                    <AdminId id={e.id} />
                  </div>
                </td>
                <td className="px-4 py-3 text-sm font-semibold tabular-nums text-[#1d201b] text-right whitespace-nowrap">
                  {formatPaise(e.amountPaise)}
                </td>
                <td className="px-4 py-3">
                  <AdminBadge variant={splitVariant(e.splitMode)}>{e.splitMode}</AdminBadge>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{e.paidByName}</td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{e.addedByName}</td>
                <td className="px-4 py-3">
                  <AdminBadge variant={e.clearedAt ? "neutral" : "positive"}>
                    {e.clearedAt ? "Cleared" : "Active"}
                  </AdminBadge>
                </td>
                <td className="px-4 py-3">
                  <AdminDate value={e.createdAt} />
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setConfirmDelete(e)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#8e4236] hover:bg-[#8e4236]/10 active:scale-[.98] transition"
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
              className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-6 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </>
      )}

      <AdminConfirm
        open={confirmDelete !== null}
        title="Delete expense"
        description={
          confirmDelete
            ? `Delete "${confirmDelete.title}" (${formatPaise(confirmDelete.amountPaise)})? This cannot be undone.`
            : ""
        }
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </AdminLayout>
  )
}
