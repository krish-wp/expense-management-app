import { NavLink } from "react-router-dom"
import { useAuth } from "../../auth"
import { LogOut, Layout, Users, Receipt, Wallet, Mail, Bell } from "lucide-react"

const adminTabs = [
  { href: "/admin", label: "Dashboard", icon: Layout },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/friendships", label: "Friendships", icon: Layout },
  { href: "/admin/expenses", label: "Expenses", icon: Receipt },
  { href: "/admin/settlements", label: "Settlements", icon: Wallet },
  { href: "/admin/invitations", label: "Invitations", icon: Mail },
  { href: "/admin/notifications", label: "Notifications", icon: Bell },
] as const

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth()

  return (
    <div className="flex h-screen overflow-hidden bg-[#1d201b]">
      {/* Sidebar — dark ink, distinct from cream user app */}
      <aside className="w-64 flex-col border-r border-[#272a25] bg-[#1d201b] text-white">
        <div className="p-4 border-b border-[#272a25]">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d7ef91] text-sm font-semibold text-[#1d201b]">
              ₹
            </span>
            <span className="font-bold text-white tracking-tight">YUNO</span>
          </div>
          <p className="mt-2 text-[0.6rem] font-bold uppercase tracking-[0.25em] text-[#d7ef91]">
            Admin
          </p>
        </div>
        <nav className="flex-1 overflow-y-auto p-2">
          {adminTabs.map((tab) => {
            const Icon = tab.icon
            return (
              <NavLink
                key={tab.href}
                to={tab.href}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? "bg-[#d7ef91] text-[#1d201b]"
                      : "text-[#73766d] hover:bg-[#272a25] hover:text-white"
                  }`
                }
                onClick={() => {}}
              >
                <Icon size={18} aria-hidden="true" />
                {tab.label}
              </NavLink>
            )
          })}
        </nav>
        <div className="p-4 border-t border-[#272a25]">
          <button
            onClick={logout}
            className="flex items-center gap-2 w-full rounded-lg px-3 py-2 text-sm font-medium text-[#f2a99c] hover:bg-[#272a25] hover:text-white active:scale-[.98] transition"
          >
            <LogOut size={16} aria-hidden="true" />
            Log out
          </button>
        </div>
      </aside>

      {/* Main content — cream surface like user app, but data-dense */}
      <main className="flex-1 overflow-y-auto bg-[#f3f2eb] p-4 sm:p-6 lg:p-8">
        <header className="flex items-center justify-between mb-6 sm:mb-8">
          <div>
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
              Admin Console
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#1d201b] sm:text-3xl">
              System Overview
            </h1>
          </div>
          {user && (
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-[#59604f]">{user.name}</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#d7ef91] text-[#1d201b] text-[0.6rem] font-bold uppercase">
                ADMIN
              </span>
            </div>
          )}
        </header>
        {children}
      </main>
    </div>
  )
}
