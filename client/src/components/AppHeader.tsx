import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell, LogOut } from 'lucide-react'
import { useAuth } from '../auth'
import { Avatar } from './Avatar'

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
      className={`sticky top-0 z-10 border-b border-neutral-200 bg-white transition-shadow ${
        scrolled ? 'shadow-header' : ''
      }`}
    >
      <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-sm font-display font-semibold tracking-tight"
          aria-label="YUNO home"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-sm font-semibold text-white"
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
              className="rounded-full ring-offset-2 hover:ring-2 hover:ring-indigo-600"
            >
              <Avatar name={user.name} size="sm" ariaLabel={user.name} />
            </Link>
            <button
              type="button"
              aria-label="Notifications"
              className="rounded-lg border border-neutral-300 bg-white p-2 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
            >
              <Bell size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              className="rounded-lg border border-neutral-300 bg-white p-2 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 sm:ml-2"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </header>
  )
}
