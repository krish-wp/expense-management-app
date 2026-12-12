import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth'
import { Avatar } from './Avatar'
import { NotificationBell } from './NotificationBell'

export function AppHeader() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const [pending, setPending] = useState(0)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    if (!user) return
    api
      .listFriendships('PENDING')
      .then(({ friendships }) =>
        setPending(
          friendships.filter((f) => f.direction === 'incoming').length,
        ),
      )
      .catch(() => setPending(0))
  }, [user, pathname])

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
          className="flex items-center gap-2.5 text-sm font-semibold tracking-tight"
          aria-label="YUNO home"
        >
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white"
          >
            ₹
          </span>
          <span className="hidden sm:inline">YUNO</span>
        </Link>

        {user && (
          <nav className="flex items-center gap-1.5 text-sm" aria-label="Main">
            <NotificationBell />
            <Link
              to="/friends/requests"
              className="rounded-lg px-2 py-1.5 font-medium text-neutral-700 hover:bg-neutral-100"
            >
              Requests
              {pending > 0 && (
                <span
                  className="ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[11px] font-semibold text-white"
                  aria-label={`${pending} pending requests`}
                >
                  {pending}
                </span>
              )}
            </Link>
            <Link
              to="/profile"
              aria-label="Profile"
              className="rounded-full ring-offset-2 hover:ring-2 hover:ring-indigo-600"
            >
              <Avatar name={user.name} size="sm" />
            </Link>
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              className="rounded-lg border border-neutral-300 p-2 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </header>
  )
}
