import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { AuthLayout } from '../components/AuthLayout'

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

export function AuthMobile() {
  const [phone, setPhone] = useState('')
  const [purpose] = useState<'LOGIN' | 'SIGNUP'>('LOGIN')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const navigate = useNavigate()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (!phone) {
      setError('Enter your mobile number')
      return
    }
    if (!/^[6-9]\d{9}$/.test(phone)) {
      setError('Enter a valid 10-digit mobile number')
      return
    }

    setPending(true)
    try {
      const result = await api.sendOtp({ phone, purpose })
      if (result.status === 200) {
        navigate(`/auth/verify-otp?phone=${encodeURIComponent(phone)}&purpose=${purpose}&next=${encodeURIComponent(next)}`)
      } else {
        setError((result as { error?: string }).error || 'Failed to send code')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="MOBILE NUMBER"
      title={purpose === 'SIGNUP' ? 'Create your account' : 'Log in to YUNO'}
      description={
        purpose === 'SIGNUP'
          ? 'Enter your mobile number to create your account.'
          : 'Enter your mobile number to log in to your account.'
      }
      footer={
        <p className="text-sm text-[#73766d]">
          Already have an account?{' '}
          <Link
            to={next === '/' ? '/auth/mobile?purpose=LOGIN' : `/auth/mobile?purpose=LOGIN&next=${encodeURIComponent(next)}`}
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
            htmlFor="otp-phone"
            className="block text-xs font-semibold text-[#4c5145]"
          >
            Mobile number
          </label>
          <div className="relative mt-1">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737666] text-sm">
              +91
            </span>
            <input
              id="otp-phone"
              name="phone"
              type="tel"
              required
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="9876543210"
              className="w-full pl-10 rounded-xl border bg-[#fffefa] px-3.5 py-3 text-sm placeholder:text-neutral-400 border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10"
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
          disabled={pending || !phone}
          className="w-full rounded-xl bg-[#526832] px-4 py-3 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition touch-active"
        >
          {pending ? 'Sending…' : `Get code via SMS`}
        </button>
      </form>
    </AuthLayout>
  )
}
