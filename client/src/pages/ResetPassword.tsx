import { useState, type FormEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { AuthLayout } from '../components/AuthLayout'

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

export function ResetPassword() {
  const { token } = useParams()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (!token) {
    return (
      <AuthLayout
        eyebrow="RESET PASSWORD"
        title="Invalid reset link"
        description="This password reset link is missing a token."
        footer={
          <p className="text-sm text-[#73766d]">
            <Link
              to={next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`}
              className="font-semibold text-[#405424] underline decoration-[#b4c58a] underline-offset-4 hover:text-[#20231d]"
            >
              Back to log in
            </Link>
          </p>
        }
      >
        <p className="mt-7 text-sm text-[#73766d]">
          The reset link appears to be invalid or has already been used.
        </p>
      </AuthLayout>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (!newPassword) {
      setError('Enter a new password')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setPending(true)
    try {
      await api.resetPassword(token!, newPassword)
      setMessage(
        'Your password has been reset. You can now log in with your new password.',
      )
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="RESET PASSWORD"
      title="Set a new password"
      description="Choose a new password for your account."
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
            htmlFor="reset-password"
            className="block text-xs font-semibold text-[#4c5145]"
          >
            New password
          </label>
          <div className="relative mt-1">
            <input
              id="reset-password"
              name="newPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10"
            />
          </div>
        </div>
        <div>
          <label
            htmlFor="reset-confirm-password"
            className="block text-xs font-semibold text-[#4c5145]"
          >
            Confirm password
          </label>
          <div className="relative mt-1">
            <input
              id="reset-confirm-password"
              name="confirmPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10"
            />
          </div>
        </div>
        {error && (
          <p className="text-sm text-[#8e4236]" role="alert">
            {error}
          </p>
        )}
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
          {pending ? 'Resetting…' : 'Reset password'}
        </button>
      </form>
    </AuthLayout>
  )
}
