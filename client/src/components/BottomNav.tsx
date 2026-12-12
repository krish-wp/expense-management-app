import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth'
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

  if (!user) return null

  return (
    <nav className="bottom-nav" aria-label="Bottom navigation">
      {tabs.map((tab) => {
        const active = tab.exact === false ? pathname.startsWith(tab.href) : pathname === tab.href
        const Icon = tab.icon
        return (
          <Link
            key={tab.href}
            to={tab.href}
            className={`nav-item ${active ? 'nav-item--active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
