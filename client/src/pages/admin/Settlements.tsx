import { useState, useEffect } from "react"
import { requireAdminUser } from "../../hooks/useAdmin"
import { useAuth } from "../../auth"
import { AdminLayout } from "./Layout"
import { api, formatPaise } from "../../api"

export function AdminSettlements() {
  const { user } = useAuth()
  const [settlements, setSettlements] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  if (!requireAdminUser(user, () => {})) {
    return null
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetSettlements(undefined, 50)
        if (!cancelled) {
          setSettlements(res.settlements)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load settlements")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <span className="text-[#59604f]">Loading settlements…</span>
        </div>
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <div className="p-6 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b]">
          {error}
        </div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
            Settlement Management
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#1d201b]">
            All Settlements
          </h1>
        </div>
        <p className="text-sm text-[#59604f]">
          View and manage all repayments across every friendship.
        </p>
      </div>

      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Settlement ID
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Payer
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Payee
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Amount
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Method
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Status
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {settlements.map((s) => (
              <tr key={s.id} className="hover:bg-[#f8f7f1]">
                <td className="px-4 py-3">
                  <span className="text-sm tabular-nums text-[#59604f] font-mono">{s.id}</span>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{s.payerName}</td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{s.payeeName}</td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#20231d]">
                  {formatPaise(s.amountPaise)}
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{s.method}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                    s.status === "CONFIRMED"
                      ? "bg-[#edf6da] text-[#405424]"
                      : s.status === "PENDING"
                        ? "bg-[#f2a99c] text-[#8e4236]"
                        : "bg-[#e5e3db] text-[#73766d]"
                  }`}>
                    {s.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete settlement of ${formatPaise(s.amountPaise)} from ${s.payerName} to ${s.payeeName}?`
                        )
                      ) {
                        api.adminDeleteSettlement(s.id).then(() => {
                          setSettlements(settlements.filter((x) => x.id !== s.id))
                        })
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#8e4236] hover:bg-[#f2a99c] active:scale-[.98] transition"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminLayout>
  )
}
