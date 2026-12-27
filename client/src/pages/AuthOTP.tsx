import { useState, type FormEvent, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { AuthLayout } from '../components/AuthLayout'

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

export function AuthOTP() {
  const [searchParams] = useSearchParams()
  const phone = searchParams.get('phone') || ''
  const purpose = (searchParams.get('purpose') as 'SIGNUP' | 'LOGIN' | 'PASSWORD_RESET') || 'LOGIN'
  const next = safeNext(searchParams.get('next'))
  const navigate = useNavigate()

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [resendBusy, setResendBusy] = useState(false)
  const [resendSeconds, setResendSeconds] = useState(0)


  useEffect(() => {
    if (resendSeconds > 0) {
      const timer = setInterval(() => setResendSeconds((s) => s - 1), 1000)
      return () => clearInterval(timer)
    }
  }, [resendSeconds])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)

    if (!code || code.length !== 6) {
      setError('Enter a 6-digit code')
      return
    }

    setPending(true)
    try {
      const result = await api.verifyOtp({ phone, code: code, purpose })
      if (result.status === 200) {
        if (result.userExists && result.userId) {
          // User exists - log them in
          navigate(`/auth/verify-otp/complete?userId=${result.userId}&purpose=${purpose}&next=${encodeURIComponent(next)}`)
        } else {
          // User doesn't exist - navigate to signup with phone pre-filled
          navigate(`/signup?phone=${encodeURIComponent(phone)}&purpose=${purpose}&next=${encodeURIComponent(next)}`)
        }
      } else {
        setError((result as { error?: string }).error || 'Verification failed')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setPending(false)
    }
  }

  async function onResend() {
    if (resendBusy || resendSeconds > 0) return
    setResendBusy(true)
    try {
      const result = await api.resendOtp({ phone, purpose })
      if (result.status === 200) {
        setResendSeconds(60)
        setMessage('Code resent')
      } else {
        setError((result as { error?: string }).error || 'Failed to resend code')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend code')
    } finally {
      setResendBusy(false)
    }
  }

  if (!phone) {
    navigate('/auth/mobile')
    return null
  }

  return (
    <AuthLayout
      eyebrow="VERIFY PHONE"
      title="Enter verification code"
      description={`We sent a 6-digit code to ${phone}. Enter it below to continue.`}
      footer={
        <p className="text-sm text-[#73766d]">
          Didn't receive the code?{' '}
          {resendSeconds > 0 ? (
            <span className="text-[#405424]">Resend in {resendSeconds}s</span>
          ) : (
            <button
              type="button"
              onClick={onResend}
              disabled={resendBusy}
              className="font-semibold text-[#405424] underline decoration-[#b4c58a] underline-offset-4 hover:text-[#20231d]"
            >
              Resend code
            </button>
          )}
        </p>
      }
    >
      <form onSubmit={onSubmit} className="mt-7 space-y-5">
        <div className="flex justify-center">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <input
              key={i}
              type="text"
              maxLength={1}
              value={code[i] || ''}
              onChange={(e) => {
                const val = (e.target as HTMLInputElement).value.replace(/\D/g, '')
                setCode((prev) => prev.slice(0, i) + val + prev.slice(i + 1))
                if (val && i < 5) {
                  const nextInput = document.getElementById(`otp-${i + 1}`)
                  if (nextInput) nextInput.focus()
                }}}
              onKeyDown={(e) => {
                if (e.key === 'Backspace' && !(e.target as HTMLInputElement).value && i > 0) {
                  const prevInput = document.getElementById(`otp-${i - 1}`)
                  if (prevInput) prevInput.focus()
                }
              }}
              autoFocus={i === 0}
              id={`otp-${i}`}
              inputMode="numeric"
              className="w-10 h-10 rounded-xl border border-[#d9d9d1] bg-[#fffefa] text-center text-xl font-bold text-[#20231d] focus:border-[#20231d] focus:ring-2 focus-ring-[#20231d]/10"
            />
          ))}
        </div>
        {error && (
          <p className="mt-2 text-xs text-[#8e4236]" role="alert">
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
          disabled={pending || code.length !== 6}
          className="w-full rounded-xl bg-[#526832] px-4 py-3 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition touch-active"
        >
          {pending ? 'Verifying…' : purpose === 'SIGNUP' ? 'Create account' : 'Log in'}
        </button>
      </form>
    </AuthLayout>
  )
}
