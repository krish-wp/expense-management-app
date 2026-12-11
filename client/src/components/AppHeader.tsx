import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../auth'

export function AppHeader() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const [pending, setPending] = useState(0)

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

  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-lg items-center justify-between gap-4 px-4 py-3">
        <Link
          to="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight"
          aria-label="Expense Sharing home"
        >
          <span
            aria-hidden="true"
            className="flex h-6 w-6 items-center justify-center rounded bg-indigo-600 text-xs font-bold text-white"
          >
            ₹
          </span>
          Expense Sharing
        </Link>

        {user && (
          <nav className="flex items-center gap-3 text-sm" aria-label="Main">
            <Link
              to="/friends/requests"
              className="text-neutral-700 underline-offset-4 hover:underline"
            >
              Requests
              {pending > 0 && (
                <span
                  className="ml-1 rounded-full bg-indigo-600 px-1.5 py-0.5 text-xs font-medium text-white"
                  aria-label={`${pending} pending requests`}
                >
                  {pending}
                </span>
              )}
            </Link>
            <span className="hidden text-neutral-500 sm:inline">
              {user.name}
            </span>
            <button
              type="button"
              onClick={logout}
              className="rounded border border-neutral-300 px-3 py-1.5 text-xs hover:bg-neutral-100"
            >
              Log out
            </button>
          </nav>
        )}
      </div>
    </header>
  )
}
