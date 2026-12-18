import { useAdmin } from "../../hooks/useAdmin"
import { AdminLayout } from "./Layout"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { Skeleton } from "../../components/Skeleton"
import {
  Users,
  UserRound,
  Receipt,
  Wallet,
  Mail,
  Bell,
} from "lucide-react"

function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string
  value: number
  icon: React.ElementType
  tone?: "default" | "warning"
}) {
  return (
    <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5">
      <div className="flex items-center justify-between">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#73766d]">
          {label}
        </p>
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${
            tone === "warning"
              ? "bg-[#fae8e4] text-[#8e4236]"
              : "bg-[#edf6da] text-[#405424]"
          }`}
        >
          <Icon size={16} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl font-bold tracking-[-0.04em] tabular-nums text-[#1d201b]">
        {value.toLocaleString("en-IN")}
      </p>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="rounded-[1.75rem] border border-[#272a25] bg-[#1d201b] p-6 sm:p-8">
        <Skeleton className="w-24 h-3" />
        <Skeleton className="w-40 h-12 mt-4" />
        <Skeleton className="w-32 h-3 mt-3" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5"
          >
            <Skeleton className="w-24 h-3" />
            <Skeleton className="w-16 h-8 mt-3" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function AdminDashboard() {
  const { stats, loading, error } = useAdmin()

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Admin console" title="Dashboard" />
        <DashboardSkeleton />
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Admin console" title="Dashboard" />
        <div className="rounded-[1.5rem] border border-[#fecaca] bg-[#fef2f2] p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load dashboard</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  const s = stats
  const accepted = s?.friendshipsByStatus?.find((f) => f.status === "ACCEPTED")?.count ?? 0
  const pending = s?.friendshipsByStatus?.find((f) => f.status === "PENDING")?.count ?? 0

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="Admin console"
        title="Dashboard"
        description="Platform health at a glance."
      />

      {/* Bold moment — dark hero card with oversized numeral */}
      <div className="rounded-[1.75rem] border border-[#272a25] bg-[#1d201b] text-white p-6 sm:p-8">
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#a0a399]">
          Total users
        </p>
        <p className="mt-2 font-display text-6xl sm:text-7xl font-bold tracking-[-0.05em] tabular-nums text-[#d7ef91]">
          {(s?.totalUsers ?? 0).toLocaleString("en-IN")}
        </p>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#a0a399]">
          <span>
            <strong className="text-white tabular-nums">{accepted}</strong> active friendships
          </span>
          <span>
            <strong className="text-white tabular-nums">{pending}</strong> pending requests
          </span>
          <span>
            <strong className="text-white tabular-nums">
              {(s?.unreadNotifications ?? 0).toLocaleString("en-IN")}
            </strong> unread notifications
          </span>
        </div>
      </div>

      {/* Secondary stats */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <StatCard
          label="Friendships"
          value={s?.totalFriendships ?? 0}
          icon={UserRound}
        />
        <StatCard
          label="Expenses"
          value={s?.totalExpenses ?? 0}
          icon={Receipt}
        />
        <StatCard
          label="Settlements"
          value={s?.totalSettlements ?? 0}
          icon={Wallet}
        />
        <StatCard
          label="Pending settlements"
          value={s?.pendingSettlements ?? 0}
          icon={Wallet}
          tone="warning"
        />
        <StatCard
          label="Active invitations"
          value={s?.activeInvitations ?? 0}
          icon={Mail}
        />
        <StatCard
          label="Notifications"
          value={s?.totalNotifications ?? 0}
          icon={Bell}
        />
      </div>

      {/* Breakdown */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#73766d]">
            Expenses
          </p>
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#59604f]">Active</span>
              <span className="font-semibold tabular-nums text-[#1d201b]">
                {(s?.activeExpenses ?? 0).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#59604f]">Cleared</span>
              <span className="font-semibold tabular-nums text-[#1d201b]">
                {(s?.clearedExpenses ?? 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#73766d]">
            Invitations
          </p>
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#59604f]">Active</span>
              <span className="font-semibold tabular-nums text-[#1d201b]">
                {(s?.activeInvitations ?? 0).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#59604f]">Expired</span>
              <span className="font-semibold tabular-nums text-[#1d201b]">
                {(s?.expiredInvitations ?? 0).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#59604f]">Revoked</span>
              <span className="font-semibold tabular-nums text-[#1d201b]">
                {(s?.revokedInvitations ?? 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}
