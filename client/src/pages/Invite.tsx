import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, UserPlus } from 'lucide-react'
import { api, type User } from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'
import { useToast } from '../components/Toast'

type Relation =
  | 'loading'
  | 'invalid'
  | 'self'
  | 'connected'
  | 'pending-out'
  | 'pending-in'
  | 'none'

export function Invite() {
  const { userId = '' } = useParams()
  const { user, loading } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [inviter, setInviter] = useState<User | null>(null)
  const [relation, setRelation] = useState<Relation>('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!user || !userId) return
    let cancelled = false
    ;(async () => {
      try {
        const { user: inv } = await api.getUser(userId)
        if (cancelled) return
        setInviter(inv)
        if (inv.id === user.id) {
          setRelation('self')
          return
        }
        const [accepted, pending] = await Promise.all([
          api.listFriendships('ACCEPTED'),
          api.listFriendships('PENDING'),
        ])
        if (cancelled) return
        if (accepted.friendships.some((f) => f.friend.id === inv.id)) {
          setRelation('connected')
          return
        }
        const p = pending.friendships.find((f) => f.friend.id === inv.id)
        if (p) {
          setRelation(p.direction === 'outgoing' ? 'pending-out' : 'pending-in')
          return
        }
        setRelation('none')
      } catch {
        if (!cancelled) setRelation('invalid')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, userId])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-24">
        <Spinner />
      </main>
    )
  }

  if (!user) {
    const next = encodeURIComponent(`/invite/${userId}`)
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-16">
        <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-6 text-center shadow-card">
          <span
            aria-hidden="true"
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-lg font-semibold text-white"
          >
            ₹
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight">
            You&apos;re invited to YUNO
          </h1>
          <p className="mt-2 text-sm text-neutral-500">
            Create an account or log in to connect with your friend.
          </p>
          <Link
            to={`/signup?next=${next}`}
            className="mt-6 block rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] transition"
          >
            Sign up
          </Link>
          <Link
            to={`/login?next=${next}`}
            className="mt-3 block rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] transition"
          >
            Log in
          </Link>
        </div>
      </main>
    )
  }

  async function connect() {
    setBusy(true)
    try {
      await api.sendFriendRequestById(userId)
      showToast('success', 'Request sent — waiting for them to accept')
      navigate('/')
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to send request',
      )
      setBusy(false)
    }
  }

  function backLink(label: string) {
    return (
      <Link
        to="/"
        className="mt-6 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {label}
      </Link>
    )
  }

  if (relation === 'loading') {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-24">
        <Spinner />
      </main>
    )
  }

  if (relation === 'invalid' || !inviter) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-24">
        <h1 className="text-2xl font-bold tracking-tight">Invalid invite link</h1>
        <p className="mt-2 text-sm text-neutral-500">
          This link is no longer valid. Ask your friend for a new one.
        </p>
        {backLink('Friends')}
      </main>
    )
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-24">
      <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-card">
        <div className="flex flex-col items-center text-center">
          <Avatar name={inviter.name} size="lg" />
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {relation === 'self'
              ? 'This is your invite link'
              : `${inviter.name} wants to connect`}
          </h1>
          <p className="mt-1 text-sm text-neutral-500">{inviter.email}</p>

          {relation === 'self' && (
            <p className="mt-4 text-sm text-neutral-500">
              Share it with friends so they can find you instantly — no need to
              type your email.
            </p>
          )}
          {relation === 'connected' && (
            <p className="mt-4 text-sm text-neutral-500">
              You&apos;re already connected with {inviter.name}.
            </p>
          )}
          {relation === 'pending-out' && (
            <p className="mt-4 text-sm text-neutral-500">
              You&apos;ve already sent {inviter.name} a request — waiting for
              them to accept.
            </p>
          )}
          {relation === 'pending-in' && (
            <p className="mt-4 text-sm text-neutral-500">
              {inviter.name} already sent you a request.
            </p>
          )}

          <div className="mt-6 w-full">
            {relation === 'none' && (
              <button
                type="button"
                onClick={connect}
                disabled={busy}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
              >
                <UserPlus size={16} aria-hidden="true" />
                {busy ? 'Sending…' : 'Connect'}
              </button>
            )}
            {relation === 'pending-in' && (
              <Link
                to="/friends/requests"
                className="block rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white text-center hover:bg-indigo-700 active:scale-[.98] transition"
              >
                View request
              </Link>
            )}
            {(relation === 'connected' || relation === 'pending-out') && (
              <Link
                to="/"
                className="block rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-center hover:bg-neutral-50 active:scale-[.98] transition"
              >
                Go to friends
              </Link>
            )}
          </div>
        </div>
      </div>
      {relation !== 'self' && backLink('Friends')}
    </main>
  )
}
