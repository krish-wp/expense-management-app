import { useState, useEffect } from "react"
import { requireAdminUser } from "../../hooks/useAdmin"
import { useAuth } from "../../auth"
import { AdminLayout } from "./Layout"
import { api, formatPaise } from "../../api"

export function AdminExpenses() {
  const { user } = useAuth()
  const [expenses, setExpenses] = useState<any[]>([])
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
        const res = await api.adminGetExpenses(undefined, 50)
        if (!cancelled) {
          setExpenses(res.expenses)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load expenses")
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
          <span className="text-[#59604f]">Loading expenses…</span>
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
            Expense Management
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#1d201b]">
            All Expenses
          </h1>
        </div>
        <p className="text-sm text-[#59604f]">
          View and manage all expenses across every friendship.
        </p>
      </div>

      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Expense ID
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Title
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Amount
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Split Mode
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Paid By
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Added By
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
            {expenses.map((e) => (
              <tr key={e.id} className="hover:bg-[#f8f7f1]">
                <td className="px-4 py-3">
                  <span className="text-sm tabular-nums text-[#59604f] font-mono">{e.id}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{e.title}</span>
                </td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#20231d]">
                  {formatPaise(e.amountPaise)}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                    e.splitMode === "EQUAL"
                      ? "bg-[#edf6da] text-[#405424]"
                      : e.splitMode === "CUSTOM"
                        ? "bg-[#f2a99c] text-[#8e4236]"
                        : "bg-[#e5e3db] text-[#73766d]"
                  }`}>
                    {e.splitMode}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{e.paidByName}</td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{e.addedByName}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                    e.clearedAt
                      ? "bg-[#e5e3db] text-[#73766d]"
                      : "bg-[#edf6da] text-[#405424]"
                  }`}>
                    {e.clearedAt ? "Cleared" : "Active"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete expense "${e.title}" (${formatPaise(e.amountPaise)})?`
                        )
                      ) {
                        api.adminDeleteExpense(e.id).then(() => {
                          setExpenses(expenses.filter((x) => x.id !== e.id))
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
