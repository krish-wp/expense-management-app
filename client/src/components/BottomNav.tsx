import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../api'
import { Home, Receipt, User, Bell } from 'lucide-react'

type Tab = { href: string; label: string; icon: React.ComponentType<{ size?: number }>; exact?: boolean }

const tabs: Tab[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/friends/requests', label: 'Requests', icon: Receipt },
  { href: '/notifications', label: 'Notifications', icon: Bell },
  { href: '/profile', label: 'Profile', icon: User },
]

export function BottomNav() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const [pending, setPending] = useState(0)
  const [unread, setUnread] = useState(0)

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

    const loadUnread = () => {
      api
        .unreadNotificationCount()
        .then(({ count }) => setUnread(count))
        .catch(() => setUnread(0))
    }
    loadUnread()
    const timer = window.setInterval(loadUnread, 30_000)
    return () => {
      window.clearInterval(timer)
    }
  }, [user, pathname])

  if (!user) return null

  return (
    <nav className="bottom-nav" aria-label="Bottom navigation">
      {tabs.map((tab) => {
        const active = tab.exact === false ? pathname.startsWith(tab.href) : pathname === tab.href
        const Icon = tab.icon
        const badgeCount =
          tab.href === '/friends/requests'
            ? pending
            : tab.href === '/notifications'
              ? unread
              : 0
        const showBadge = badgeCount > 0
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
                  aria-label={
                    tab.href === '/friends/requests'
                      ? `${pending} pending requests`
                      : `${unread} unread notifications`
                  }
                >
                  {badgeCount > 99 ? '99+' : badgeCount}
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
