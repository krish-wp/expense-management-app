import { useState, useEffect } from "react"
import { requireAdminUser } from "../../hooks/useAdmin"
import { useAuth } from "../../auth"
import { AdminLayout } from "./Layout"
import { api } from "../../api"

export function AdminFriendships() {
  const { user } = useAuth()
  const [friendships, setFriendships] = useState<any[]>([])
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
        const res = await api.adminGetFriendships(undefined, 50)
        if (!cancelled) {
          setFriendships(res.friendships)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load friendships")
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
          <span className="text-[#59604f]">Loading friendships…</span>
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
            Friendship Management
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#1d201b]">
            All Friendships
          </h1>
        </div>
        <p className="text-sm text-[#59604f]">
          Manage all two-person connections across YUNO.
        </p>
      </div>

      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Friendship ID
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                User 1
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                User 2
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Status
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db] text-right">
                Expenses
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db] text-right">
                Settlements
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {friendships.map((f) => (
              <tr key={f.id} className="hover:bg-[#f8f7f1]">
                <td className="px-4 py-3">
                  <span className="text-sm tabular-nums text-[#59604f] font-mono">{f.id}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{f.user1Name}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{f.user2Name}</span>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                    f.status === "ACCEPTED"
                      ? "bg-[#edf6da] text-[#405424]"
                      : f.status === "PENDING"
                        ? "bg-[#f2a99c] text-[#8e4236]"
                        : "bg-[#e5e3db] text-[#73766d]"
                  }`}>
                    {f.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#59604f] text-right">
                  {f.expenseCount}
                </td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#59604f] text-right">
                  {f.settlementCount}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete friendship between ${f.user1Name} and ${f.user2Name}? This will also delete all their expenses and settlements.`
                        )
                      ) {
                        api.adminDeleteFriendship(f.id).then(() => {
                          setFriendships(friendships.filter((x) => x.id !== f.id))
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
