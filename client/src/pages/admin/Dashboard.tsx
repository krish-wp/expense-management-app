import { useAdmin, requireAdminUser } from "../../hooks/useAdmin"
import { useAuth } from "../../auth"
import { AdminLayout } from "./Layout"
import { formatPaise } from "../../api"

const statCards = [
  { label: "Total Users", key: "totalUsers", color: "text-[#1d201b]" },
  { label: "Total Friendships", key: "totalFriendships", color: "text-[#526832]" },
  { label: "Total Expenses", key: "totalExpenses", color: "text-[#526832]" },
  { label: "Total Settlements", key: "totalSettlements", color: "text-[#526832]" },
  { label: "Pending Settlements", key: "pendingSettlements", color: "text-[#8e4236]" },
  { label: "Active Invitations", key: "activeInvitations", color: "text-[#8e4236]" },
] as const

export function AdminDashboard() {
  const { user } = useAuth()
  const { stats, loading, error } = useAdmin()

  if (!requireAdminUser(user, () => {})) {
    return null
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <span className="text-[#59604f]">Loading admin data…</span>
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {statCards.map((card) => {
          const value = (stats as any)?.[card.key] ?? 0
          return (
            <div
              key={card.key}
              className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5"
            >
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
                {card.label}
              </p>
              <p className="mt-2 font-display text-3xl font-semibold tracking-[-0.04em] tabular-nums {card.color}">
                {card.label === "Total Users" || card.label === "Total Friendships"
                  ? value
                  : formatPaise(value)}
              </p>
            </div>
          )
        })}
      </div>

      <div className="mt-8 sm:mt-10 rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5 lg:p-7">
        <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
          System Overview
        </p>
        <h2 className="mt-1 text-xl font-semibold tracking-[-0.04em] text-[#1d201b]">
          Platform activity at a glance
        </h2>
        <p className="mt-1 text-sm text-[#73766d]">
          Monitor all users, friendships, expenses, and settlements across YUNO.
        </p>

        <div className="mt-6">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                  Metric
                </th>
                <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db] text-right">
                  Value
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="px-4 py-3 text-sm text-[#59604f]">Total Users</td>
                <td className="px-4 py-3 text-sm tabular-nums font-semibold text-[#1d201b] text-right">
                  {stats?.totalUsers?.toLocaleString() ?? 0}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm text-[#59604f]">Active Friendships</td>
                <td className="px-4 py-3 text-sm tabular-nums font-semibold text-[#1d201b] text-right">
                  {stats?.friendshipsByStatus?.find((f: any) => f.status === "ACCEPTED")?.count?.toLocaleString() ?? 0}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm text-[#59604f]">Pending Requests</td>
                <td className="px-4 py-3 text-sm tabular-nums font-semibold text-[#1d201b] text-right">
                  {stats?.friendshipsByStatus?.find((f: any) => f.status === "PENDING")?.count?.toLocaleString() ?? 0}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm text-[#59604f]">Pending Settlements</td>
                <td className="px-4 py-3 text-sm tabular-nums font-semibold text-[#8e4236] text-right">
                  {stats?.pendingSettlements?.toLocaleString() ?? 0}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 text-sm text-[#59604f]">Unread Notifications</td>
                <td className="px-4 py-3 text-sm tabular-nums font-semibold text-[#1d201b] text-right">
                  {stats?.unreadNotifications?.toLocaleString() ?? 0}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  )
}
