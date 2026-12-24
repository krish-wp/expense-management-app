import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../api'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { Home, Users, UserPlus, User, Bell } from 'lucide-react'

type Tab = {
  href: string
  label: string
  icon: React.ComponentType<{ size?: number }>
  exact?: boolean
  match?: (pathname: string) => boolean
}

const tabs: Tab[] = [
  { href: '/', label: 'Home', icon: Home },
  {
    href: '/friends',
    label: 'Friends',
    icon: Users,
    match: (p) =>
      p === '/friends' ||
      (p.startsWith('/friends/') && !p.startsWith('/friends/requests')),
  },
  { href: '/friends/requests', label: 'Requests', icon: UserPlus },
  { href: '/notifications', label: 'Alerts', icon: Bell },
  { href: '/profile', label: 'Profile', icon: User },
]

function haptic(style: 'light' | 'medium' | 'heavy' = 'light') {
  // Capacitor haptics on native; no-op on web.
  if (typeof window !== 'undefined' && !(window as any).Capacitor) return
  ;(window as any).Capacitor?.Plugins?.Haptics?.impact?.({ style })
}

export function BottomNav() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const [pending, setPending] = useState(0)
  const [unread, setUnread] = useState(0)

  const refresh = useCallback(() => {
    if (!user) return
    void api
      .listFriendships('PENDING', true)
      .then(({ friendships }) =>
        setPending(
          friendships.filter((f) => f.direction === 'incoming').length,
        ),
      )
      .catch(() => {})
    void api
      .unreadNotificationCount()
      .then(({ count }) => setUnread(count))
      .catch(() => {})
  }, [user])

  useEffect(() => {
    refresh()
  }, [refresh, pathname])

  useAutoRefresh(refresh, 30_000)

  if (!user) return null

  return (
    <nav className="bottom-nav" aria-label="Bottom navigation">
      {tabs.map((tab) => {
        const active = tab.match
          ? tab.match(pathname)
          : tab.exact === false
            ? pathname.startsWith(tab.href)
            : pathname === tab.href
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
            onClick={() => haptic('light')}
            className={`nav-item ${active ? 'nav-item--active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <span className="relative">
              <Icon size={20} aria-hidden="true" />
              {showBadge && (
                <span
                  className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#526832] px-1 text-[10px] font-semibold leading-none text-white"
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
