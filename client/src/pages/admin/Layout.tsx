import { useState } from "react"
import { NavLink } from "react-router-dom"
import { useAuth } from "../../auth"
import { ToastProvider } from "../../components/Toast"
import {
  LogOut,
  LayoutDashboard,
  Users,
  UserRound,
  Receipt,
  Wallet,
  Mail,
  Bell,
  Menu,
  X,
} from "lucide-react"

const adminTabs = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/friendships", label: "Friendships", icon: UserRound },
  { href: "/admin/expenses", label: "Expenses", icon: Receipt },
  { href: "/admin/settlements", label: "Settlements", icon: Wallet },
  { href: "/admin/invitations", label: "Invitations", icon: Mail },
  { href: "/admin/notifications", label: "Notifications", icon: Bell },
] as const

function SidebarNav({
  onNavigate,
  variant,
}: {
  onNavigate?: () => void
  variant: "desktop" | "mobile"
}) {
  const { logout } = useAuth()

  return (
    <>
      <div className="p-4 border-b border-[#272a25]">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#d7ef91] text-sm font-bold text-[#1d201b]">
            ₹
          </span>
          <span className="font-bold text-white tracking-tight">YUNO</span>
        </div>
        <p className="mt-2 text-[0.6rem] font-bold uppercase tracking-[0.25em] text-[#d7ef91]">
          Admin
        </p>
      </div>
      <nav className="flex-1 overflow-y-auto p-2" aria-label="Admin navigation">
        {adminTabs.map((tab) => {
          const Icon = tab.icon
          return (
            <NavLink
              key={tab.href}
              to={tab.href}
              end={tab.href === "/admin"}
              onClick={onNavigate}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? "bg-[#d7ef91] text-[#1d201b]"
                    : "text-[#a0a399] hover:bg-[#272a25] hover:text-white"
                }`
              }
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
          className="flex items-center gap-2 w-full rounded-lg px-3 py-2.5 text-sm font-medium text-[#f2a99c] hover:bg-[#272a25] hover:text-white active:scale-[.98] transition"
        >
          <LogOut size={16} aria-hidden="true" />
          Log out
        </button>
      </div>
      {variant === "mobile" && (
        <button
          onClick={onNavigate}
          aria-label="Close menu"
          className="absolute top-4 right-4 rounded-lg p-2 text-[#a0a399] hover:bg-[#272a25] hover:text-white transition"
        >
          <X size={20} aria-hidden="true" />
        </button>
      )}
    </>
  )
}

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden bg-[#1d201b]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 flex-col border-r border-[#272a25] bg-[#1d201b]">
        <SidebarNav variant="desktop" />
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-72 flex flex-col bg-[#1d201b] border-r border-[#272a25] shadow-none">
            <SidebarNav
              variant="mobile"
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#f3f2eb]">
        {/* Mobile top bar */}
        <header className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-[#e5e3db] bg-[#f3f2eb] safe-area-top">
          <button
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="rounded-lg p-2 text-[#59604f] hover:bg-[#f3f2eb] transition touch-target"
          >
            <Menu size={20} aria-hidden="true" />
          </button>
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1d201b] text-xs font-bold text-[#d7ef91]">
              ₹
            </span>
            <span className="text-sm font-bold text-[#1d201b]">YUNO Admin</span>
          </div>
          {user && (
            <span className="ml-auto inline-flex items-center px-2 py-0.5 rounded-full bg-[#d7ef91] text-[#1d201b] text-[0.6rem] font-bold uppercase">
              Admin
            </span>
          )}
        </header>

        {/* Content area */}
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          {/* Desktop header */}
          <header className="hidden lg:flex items-center justify-between mb-8">
            <div />
            {user && (
              <div className="flex items-center gap-3">
                <span className="text-sm font-medium text-[#59604f]">
                  {user.name}
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#d7ef91] text-[#1d201b] text-[0.6rem] font-bold uppercase tracking-wide">
                  Admin
                </span>
              </div>
            )}
          </header>
          <ToastProvider>{children}</ToastProvider>
        </main>
      </div>
    </div>
  )
}
