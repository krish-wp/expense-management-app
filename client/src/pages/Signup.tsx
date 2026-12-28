import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../auth'
import { AuthLayout } from '../components/AuthLayout'

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

function passwordStrength(value: string): 'weak' | 'fair' | 'strong' {
  const len = value.length
  const hasUpper = /[A-Z]/.test(value)
  const hasLower = /[a-z]/.test(value)
  const hasDigit = /\d/.test(value)
  const hasSymbol = /[^A-Za-z0-9]/.test(value)
  const score = [len >= 8, hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length
  if (score < 3) return 'weak'
  if (score < 5) return 'fair'
  return 'strong'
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
  const [fieldError, setFieldError] = useState<{
    name?: string; email?: string; phone?: string; password?: string
  }>({})
  const [pending, setPending] = useState(false)

  if (user) return <Navigate to={next} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setFieldError({})

    let invalid = false
    if (!name.trim()) {
      setFieldError((prev) => ({ ...prev, name: 'Enter your name' }))
      invalid = true
    }
    if (!email.includes('@')) {
      setFieldError((prev) => ({ ...prev, email: 'Enter a valid email' }))
      invalid = true
    }
    const phoneDigits = phone.replace(/\D/g, '')
    if (phoneDigits.length !== 10 || !/^[6-9]/.test(phoneDigits)) {
      setFieldError((prev) => ({ ...prev, phone: 'Enter a valid 10-digit mobile number' }))
      invalid = true
    }
    if (!password) {
      setFieldError((prev) => ({ ...prev, password: 'Create a password' }))
      invalid = true
    }
    if (invalid) return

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
    <AuthLayout
      eyebrow="GET STARTED"
      title="Create your account"
      description="A clearer, more comfortable way to share expenses with your people."
      footer={
        <p className="text-sm text-[#73766d]">
          Already have an account?{' '}
          <Link
            to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`}
            className="inline-flex min-h-[44px] items-center px-1.5 -mx-1.5 -my-2 font-semibold text-[#405424] underline decoration-[#b4c58a] underline-offset-4 hover:text-[#20231d]"
          >
            Log in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} className="mt-7 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label
            htmlFor="signup-name"
            className="block text-xs font-semibold text-[#4c5145]"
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
              onChange={(e) => {
                setName(e.target.value)
                setFieldError((prev) => ({ ...prev, name: undefined }))
              }}
              className={`w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 ${
                fieldError.name || error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-[#d9d9d1] focus:border-[#59604f] focus:ring-2 focus:ring-[#59604f]/10'
              }`}
            />
            {fieldError.name && (
              <CircleAlert
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                aria-hidden="true"
              />
            )}
          </div>
          {fieldError.name && (
            <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">
              {fieldError.name}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor="signup-email"
            className="block text-xs font-semibold text-[#4c5145]"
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
              onChange={(e) => {
                setEmail(e.target.value)
                setFieldError((prev) => ({ ...prev, email: undefined }))
              }}
              className={`w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 ${
                fieldError.email || error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-[#d9d9d1] focus:border-[#59604f] focus:ring-2 focus:ring-[#59604f]/10'
              }`}
            />
            {fieldError.email && (
              <CircleAlert
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                aria-hidden="true"
              />
            )}
          </div>
          {fieldError.email && (
            <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">
              {fieldError.email}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor="signup-phone"
            className="block text-xs font-semibold text-[#4c5145]"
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
              onChange={(e) => {
                setPhone(e.target.value)
                setFieldError((prev) => ({ ...prev, phone: undefined }))
              }}
              className={`w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 tabular-nums ${
                fieldError.phone || error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-[#d9d9d1] focus:border-[#59604f] focus:ring-2 focus:ring-[#59604f]/10'
              }`}
            />
            {fieldError.phone && (
              <CircleAlert
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                aria-hidden="true"
              />
            )}
          </div>
          {fieldError.phone ? (
            <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">
              {fieldError.phone}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-[#85877e]">
              One account per mobile number.
            </p>
          )}
        </div>

        <div className="min-w-0">
          <label
            htmlFor="signup-password"
            className="block text-xs font-semibold text-[#4c5145]"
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
              onChange={(e) => {
                setPassword(e.target.value)
                setFieldError((prev) => ({ ...prev, password: undefined }))
              }}
              className={`w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 pr-11 text-sm placeholder:text-neutral-400 ${
                fieldError.password || error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-[#d9d9d1] focus:border-[#59604f] focus:ring-2 focus:ring-[#59604f]/10'
              }`}
            />
            {fieldError.password && (
              <CircleAlert
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                aria-hidden="true"
              />
            )}
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="touch-target absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#73766d] hover:text-[#20231d] active:scale-[.95] transition"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? (
                <EyeOff size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
            </button>
          </div>
          {fieldError.password ? (
            <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">
              {fieldError.password}
            </p>
          ) : (
            <>
              {password && (
                <p className="mt-1.5 text-xs text-[#73766d]">
                  Strength:{' '}
                  <span
                    className={`font-semibold ${
                      passwordStrength(password) === 'weak'
                        ? 'text-[#8e4236]'
                        : passwordStrength(password) === 'fair'
                          ? 'text-amber-700'
                          : 'text-[#526832]'
                    }`}
                  >
                    {passwordStrength(password)}
                  </span>
                </p>
              )}
              <p className="mt-1.5 text-xs text-[#85877e]">
                At least 8 characters.
              </p>
            </>
          )}
        </div>

        {error && (
          <p className="text-sm text-[#8e4236] sm:col-span-2" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-[#526832] px-4 py-3 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition sm:col-span-2 touch-active"
        >
          {pending ? 'Creating…' : 'Create account'}
        </button>
      </form>
    </AuthLayout>
  )
}
