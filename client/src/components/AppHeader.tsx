import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogOut } from 'lucide-react'
import { useAuth } from '../auth'
import { Avatar } from './Avatar'
import { ConfirmDialog } from './ConfirmDialog'

export function AppHeader() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  function handleConfirmLogout() {
    setShowLogoutConfirm(false)
    void logout()
    navigate('/login', { replace: true })
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      <header
        className={`sticky top-0 z-20 bg-[#f3f2eb]/95 backdrop-blur-md transition-shadow ${
          scrolled ? 'shadow-header' : ''
        } safe-area-top safe-area-left safe-area-right`}
      >
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-display font-semibold tracking-tight"
            aria-label="YUNO home"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f8f7f1] text-sm font-semibold text-[#59604f]"
            >
              ₹
            </span>
            <span className="block sm:hidden">YUNO</span>
            <span className="hidden sm:inline">YUNO</span>
          </Link>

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
                onClick={() => setShowLogoutConfirm(true)}
                aria-label="Log out"
                className="touch-target rounded-xl border-0 bg-[#f3f2eb] p-2 text-[#59604f] hover:bg-[#e5e3db] hover:text-[#20231d] active:scale-[.98] transition"
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      </header>

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleConfirmLogout}
        title="Log out?"
        description="You'll be signed out of your account. Your data stays safe on our servers."
        confirmLabel="Log out"
        cancelLabel="Stay signed in"
      />
    </>
  )
}
