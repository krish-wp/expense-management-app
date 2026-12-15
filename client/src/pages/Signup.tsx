import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../auth'

/** Only allow same-site absolute paths as a post-signup destination. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

export function Signup() {
  const { user, signup } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (user) return <Navigate to={next} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPending(true)
    try {
      await signup(name, email, phone, password)
      navigate(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-6 sm:py-16">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-card">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-lg font-semibold text-white"
          >
            ₹
          </span>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Sign up</h1>
        </div>
        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-normal text-neutral-600"
            >
              Name
            </label>
            <div className="relative mt-1">
              <input
                id="signup-name"
                name="name"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                  error
                    ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                }`}
              />
              {error && (
                <CircleAlert
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-normal text-neutral-600"
            >
              Email
            </label>
            <div className="relative mt-1">
              <input
                id="signup-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                  error
                    ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                }`}
              />
              {error && (
                <CircleAlert
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
          <div>
            <label
              htmlFor="signup-phone"
              className="block text-xs font-normal text-neutral-600"
            >
              Mobile number
            </label>
            <div className="relative mt-1">
              <input
                id="signup-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                autoComplete="tel"
                placeholder="10-digit mobile number…"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                  error
                    ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                } tabular-nums`}
              />
              {error && (
                <CircleAlert
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                  aria-hidden="true"
                />
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              One account per mobile number.
            </p>
          </div>
          <div>
            <label
              htmlFor="signup-password"
              className="block text-xs font-normal text-neutral-600"
            >
              Password
            </label>
            <div className="relative mt-1">
              <input
                id="signup-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`w-full rounded-lg border bg-white px-3 py-2.5 pr-11 text-sm placeholder:text-neutral-400 ${
                  error
                    ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                }`}
              />
              {error && (
                <CircleAlert
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                  aria-hidden="true"
                />
              )}
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-500 hover:text-neutral-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <EyeOff size={16} aria-hidden="true" />
                ) : (
                  <Eye size={16} aria-hidden="true" />
                )}
              </button>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              At least 8 characters.
            </p>
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
          >
            {pending ? 'Creating…' : 'Create account'}
          </button>
        </form>
        <p className="mt-4 text-sm text-neutral-600">
          Already have an account?{' '}
          <Link
            to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`}
            className="font-semibold text-indigo-600 hover:underline"
          >
            Log in
          </Link>
        </p>
      </div>
    </main>
  )
}
