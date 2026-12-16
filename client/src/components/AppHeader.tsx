import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../auth'
import { Avatar } from './Avatar'
import { NotificationBell } from './NotificationBell'

export function AppHeader() {
  const { user, logout } = useAuth()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`sticky top-0 z-10 border-b border-[#e5e3db] bg-[#fffefa] transition-shadow ${
        scrolled ? 'shadow-header' : ''
      }`}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-sm font-display font-semibold tracking-tight"
          aria-label="YUNO home"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1d201b] text-sm font-semibold text-[#d7ef91]"
          >
            ₹
          </span>
          <span className="hidden sm:inline">YUNO</span>
        </Link>

        {user && (
          <nav className="flex items-center gap-1.5 text-sm" aria-label="Main">
            <Link
              to="/profile"
              aria-label="Profile"
              className="rounded-full ring-offset-2 hover:ring-2 hover:ring-[#59604f]"
            >
              <Avatar name={user.name} size="sm" ariaLabel={user.name} />
            </Link>
            <NotificationBell />
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              className="rounded-xl border border-[#e5e3db] bg-[#fffefa] p-2 text-[#59604f] hover:bg-[#f3f2eb] hover:text-[#20231d] sm:ml-2"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </header>
  )
}
