import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { AuthLayout } from '../components/AuthLayout'

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid email')
      return
    }

    setPending(true)
    try {
      await api.forgotPassword(email)
      // Always show success to prevent email enumeration.
      setMessage(
        'If an account exists for that email, a password reset link has been sent.',
      )
      setEmail('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reset link')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="FORGOT PASSWORD"
      title="Reset your password"
      description="Enter your email and we’ll send a link to set a new password."
      footer={
        <p className="text-sm text-[#73766d]">
          Remember your password?{' '}
          <Link
            to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`}
            className="font-semibold text-[#405424] underline decoration-[#b4c58a] underline-offset-4 hover:text-[#20231d]"
          >
            Log in
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} className="mt-7 space-y-5">
        <div>
          <label
            htmlFor="reset-email"
            className="block text-xs font-semibold text-[#4c5145]"
          >
            Email
          </label>
          <div className="relative mt-1">
            <input
              id="reset-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 ${
                error
                  ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                  : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
              }`}
            />
          </div>
          {error && (
            <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">
              {error}
            </p>
          )}
        </div>
        {message && (
          <p className="mt-2 text-sm font-medium text-[#405424]" role="status">
            {message}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-xl bg-[#526832] px-4 py-3 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition touch-active"
        >
          {pending ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
    </AuthLayout>
  )
}
