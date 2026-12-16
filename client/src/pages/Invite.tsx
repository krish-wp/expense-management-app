import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Link2 } from 'lucide-react'
import { api } from '../api'
import { useAuth } from '../auth'
import { useToast } from '../components/Toast'

function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/'
}

/** Build the invite page path, carrying this page's own `next` along as a nested param. */
function invitePath(token: string, next: string): string {
  return next === '/'
    ? `/invite/${token}`
    : `/invite/${token}?next=${encodeURIComponent(next)}`
}

export function Invite() {
  const { token = '' } = useParams()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  const { user } = useAuth()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [inviter, setInviter] = useState<{ id: string; name: string } | null>(
    null,
  )
  const [status, setStatus] = useState<
    | 'loading'
    | 'invalid'
    | 'expired'
    | 'self'
    | 'connected'
    | 'pending'
    | 'ready'
  >('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token) {
      setStatus('invalid')
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const result = await api.resolveInvitation(token)
        if (cancelled) return
        if (!result.valid) {
          const msg = (result as { error?: string }).error || ''
          if (msg.includes('expired') || msg.includes('revoked')) {
            setStatus('expired')
          } else {
            setStatus('invalid')
          }
          return
        }
        setInviter(result.inviter)
        if (!user) {
          setStatus('ready')
          return
        }
        if (result.inviter.id === user.id) {
          setStatus('self')
          return
        }
        setStatus('ready')
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : ''
          if (msg.includes('expired') || msg.includes('revoked')) {
            setStatus('expired')
          } else {
            setStatus('invalid')
          }
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, user])

  const acceptInvitation = useCallback(async () => {
    if (!token) return
    setBusy(true)
    try {
      await api.acceptInvitation(token)
      setBusy(false)
      setStatus('pending')
      showToast('success', 'Connected with your friend')
      navigate('/')
    } catch (err) {
      setBusy(false)
      const msg = err instanceof Error ? err.message : 'Failed to connect'
      if (msg.includes('expired')) setStatus('expired')
      else if (msg.includes('Already connected')) setStatus('connected')
      else showToast('error', msg)
    }
  }, [token, showToast, navigate])

  if (status === 'loading') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
        <div className="flex items-center justify-center min-h-[200px]">
          <div className="w-8 h-8 border-4 border-neutral-200 border-t-indigo-600 rounded-full animate-spin" />
        </div>
      </main>
    )
  }

  if (!user && status === 'ready') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
        <div className="w-full rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-7">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-[#1d201b] text-lg font-semibold text-[#d7ef91]"
            >
              ₹
            </span>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Connect with {inviter?.name}
            </h1>
          </div>
          <p className="mt-2 text-sm text-neutral-500">
            {inviter?.name} invited you to connect on YUNO. Create an account or
            log in to accept the invitation.
          </p>
          <div className="mt-6 space-y-3">
            <button
              type="button"
              onClick={() => {
                navigate(`/signup?next=${encodeURIComponent(invitePath(token, next))}`)
              }}
              className="w-full rounded-xl bg-[#d7ef91] px-4 py-3 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] transition"
            >
              Create account
            </button>
            <button
              type="button"
              onClick={() => {
                navigate(`/login?next=${encodeURIComponent(invitePath(token, next))}`)
              }}
              className="w-full rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-3 text-sm font-semibold text-[#4c5145] hover:bg-[#f1f0e9] active:scale-[.98] transition"
            >
              Log in
            </button>
          </div>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back
          </Link>
        </div>
      </main>
    )
  }

  if (status === 'self') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 text-center sm:p-7">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">This is your invite link</h1>
          <p className="mt-2 text-sm text-neutral-500">
            Share this link with friends so they can connect with you.
          </p>
          <Link
            to="/invite-friend"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#d7ef91] px-4 py-3 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] transition"
          >
            <Link2 size={16} aria-hidden="true" />
            Create Invite Link
          </Link>
          <Link
            to="/"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back
          </Link>
        </div>
      </main>
    )
  }

  if (status === 'connected') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 text-center sm:p-7">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Already connected</h1>
          <p className="mt-2 text-sm text-neutral-500">
            You&rsquo;re already connected with {inviter?.name}.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex rounded-xl bg-[#d7ef91] px-4 py-3 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] transition"
          >
            Go to friends
          </Link>
        </div>
      </main>
    )
  }

  if (status === 'expired') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 text-center sm:p-7">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Invite link expired</h1>
          <p className="mt-2 text-sm text-neutral-500">
            This invite link has expired. Ask your friend for a new one.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back
          </Link>
        </div>
      </main>
    )
  }

  if (status === 'invalid') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
        <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 text-center sm:p-7">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Invalid invite link</h1>
          <p className="mt-2 text-sm text-neutral-500">
            This link is no longer valid. Ask your friend for a new one.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back
          </Link>
        </div>
      </main>
    )
  }

  // status === 'ready' && user is logged in
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 pb-24 sm:px-6 sm:py-12">
      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-7">
        <div className="flex flex-col items-center text-center">
          {inviter && (
            <div className="mb-4">
              <span
                className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-200 text-neutral-600 font-semibold"
                aria-hidden="true"
              >
                {inviter.name.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Connect with {inviter?.name}
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            {inviter?.name} invited you to connect on YUNO. Tap Connect to
            become friends and start sharing expenses.
          </p>
          <button
            type="button"
            onClick={acceptInvitation}
            disabled={busy}
            className="mt-6 w-full rounded-xl bg-[#d7ef91] px-4 py-3 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] disabled:opacity-50 transition"
          >
            {busy ? 'Connecting…' : 'Connect'}
          </button>
          <Link
            to="/"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back
          </Link>
        </div>
      </div>
    </main>
  )
}
