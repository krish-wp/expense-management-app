import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../api'
import { Home, Receipt, User } from 'lucide-react'

type Tab = { href: string; label: string; icon: React.ComponentType<{ size?: number }>; exact?: boolean }

const tabs: Tab[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/friends/requests', label: 'Requests', icon: Receipt },
  { href: '/profile', label: 'Profile', icon: User },
]

export function BottomNav() {
  const { pathname } = useLocation()
  const { user } = useAuth()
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

  if (!user) return null

  return (
    <nav className="bottom-nav" aria-label="Bottom navigation">
      {tabs.map((tab) => {
        const active = tab.exact === false ? pathname.startsWith(tab.href) : pathname === tab.href
        const Icon = tab.icon
        const showBadge = tab.href === '/friends/requests' && pending > 0
        return (
          <Link
            key={tab.href}
            to={tab.href}
            className={`nav-item ${active ? 'nav-item--active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <span className="relative">
              <Icon size={20} aria-hidden="true" />
              {showBadge && (
                <span
                  className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold leading-none text-white"
                  aria-label={`${pending} pending requests`}
                >
                  {pending}
                </span>
              )}
            </span>
            <span>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
