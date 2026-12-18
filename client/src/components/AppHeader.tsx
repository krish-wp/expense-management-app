import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, ArrowLeft } from 'lucide-react'
import { useAuth } from '../auth'
import { Avatar } from './Avatar'

export function AppHeader() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)

  const isHome = pathname === '/'
  const showBack = !isHome

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const handleBack = () => {
    navigate(-1)
  }

  return (
    <header
      className={`sticky top-0 z-20 border-b border-[#e5e3db] bg-[#fffefa]/95 backdrop-blur-md transition-shadow ${
        scrolled ? 'shadow-header' : ''
      } safe-area-top safe-area-left safe-area-right`}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {showBack ? (
          <button
            type="button"
            onClick={handleBack}
            aria-label="Go back"
            className="touch-target rounded-lg p-2 text-[#59604f] hover:bg-[#f3f2eb] active:scale-[.98] transition"
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
        ) : (
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-display font-semibold tracking-tight"
            aria-label="YUNO home"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1d201b] text-sm font-semibold text-[#d7ef91]"
            >
              ₹
            </span>
            <span className="block sm:hidden">YUNO</span>
            <span className="hidden sm:inline">YUNO</span>
          </Link>
        )}

        {user && (
          <nav className="flex items-center gap-1 text-sm" aria-label="Main">
            <Link
              to="/profile"
              aria-label="Profile"
              className="touch-target rounded-full ring-offset-2 hover:ring-2 hover:ring-[#59604f] p-2"
            >
              <Avatar name={user.name} size="sm" ariaLabel={user.name} />
            </Link>
            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              className="touch-target rounded-xl border border-[#e5e3db] bg-[#fffefa] p-2 text-[#59604f] hover:bg-[#f3f2eb] hover:text-[#20231d] active:scale-[.98] transition"
            >
              <LogOut size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </header>
  )
}
