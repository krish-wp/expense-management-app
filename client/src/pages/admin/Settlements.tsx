import { useState, useEffect } from "react"
import { AdminLayout } from "./Layout"
import { api, formatPaise } from "../../api"
import { AdminTable, AdminTh, AdminId, AdminBadge, AdminDate } from "../../components/admin/AdminTable"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { AdminConfirm } from "../../components/admin/AdminConfirm"
import { EmptyState } from "../../components/EmptyState"
import { Skeleton } from "../../components/Skeleton"
import { useToast } from "../../components/Toast"
import { Wallet } from "lucide-react"

type Settlement = {
  id: string
  payerName: string
  payeeName: string
  amountPaise: number
  method: string
  status: string
  createdAt: string
}

export function AdminSettlements() {
  const [settlements, setSettlements] = useState<Settlement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Settlement | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const { showToast } = useToast()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetSettlements(undefined, 50)
        if (!cancelled) {
          setSettlements(res.settlements)
          setNextCursor(res.nextCursor)
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load settlements")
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
      await api.adminDeleteSettlement(confirmDelete.id)
      setSettlements((prev) => prev.filter((x) => x.id !== confirmDelete.id))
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
      const res = await api.adminGetSettlements(nextCursor, 50)
      setSettlements((prev) => [...prev, ...res.settlements])
      setNextCursor(res.nextCursor)
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load more settlements")
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Settlement management" title="All settlements" />
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="w-24 h-4" />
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
        <AdminPageHeader eyebrow="Settlement management" title="All settlements" />
        <div className="rounded-[1.5rem] border-0 bg-[#991b1b]/10 p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load settlements</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  const statusVariant = (s: string) =>
    s === "CONFIRMED" ? "positive" : s === "PENDING" ? "negative" : "neutral"

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="Settlement management"
        title="All settlements"
        description="View and manage all repayments across every friendship."
      />

      {settlements.length === 0 ? (
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <EmptyState
            icon={Wallet}
            title="No settlements yet"
            hint="Settlements will appear here when users settle up."
          />
        </div>
      ) : (
        <>
        <AdminTable minWidth="780px" label="Settlements list">
          <thead>
            <tr>
              <AdminTh>Payer</AdminTh>
              <AdminTh>Payee</AdminTh>
              <AdminTh align="right">Amount</AdminTh>
              <AdminTh>Method</AdminTh>
              <AdminTh>Status</AdminTh>
              <AdminTh>Date</AdminTh>
              <AdminTh>Actions</AdminTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {settlements.map((s) => (
              <tr key={s.id} className="hover:bg-[#f8f7f1] transition-colors">
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{s.payerName}</span>
                  <div className="mt-0.5">
                    <AdminId id={s.id} />
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{s.payeeName}</span>
                </td>
                <td className="px-4 py-3 text-sm font-semibold tabular-nums text-[#1d201b] text-right whitespace-nowrap">
                  {formatPaise(s.amountPaise)}
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{s.method}</td>
                <td className="px-4 py-3">
                  <AdminBadge variant={statusVariant(s.status)}>{s.status}</AdminBadge>
                </td>
                <td className="px-4 py-3">
                  <AdminDate value={s.createdAt} />
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setConfirmDelete(s)}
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
        title="Delete settlement"
        description={
          confirmDelete
            ? `Delete the settlement of ${formatPaise(confirmDelete.amountPaise)} from ${confirmDelete.payerName} to ${confirmDelete.payeeName}? This cannot be undone.`
            : ""
        }
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </AdminLayout>
  )
}
