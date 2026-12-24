import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, Clock } from 'lucide-react'
import {
  api,
  ApiError,
  type ActivityItem,
  type Friendship,
} from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { ActivityList } from '../components/ActivityList'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { useFriendshipEvents } from '../hooks/useFriendshipEvents'

export function Activity() {
  const { friendshipId = '' } = useParams()
  const { user, loading } = useAuth()

  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [friendshipLoading, setFriendshipLoading] = useState(true)
  const [activityLoading, setActivityLoading] = useState(true)
  const [activityError, setActivityError] = useState<string | null>(null)
  const [friendshipError, setFriendshipError] = useState<
    'notfound' | 'failed' | null
  >(null)

  // Drop stale data when the route id changes — never show the previous
  // feed's content or errors while the next one loads.
  const idRef = useRef(friendshipId)
  useLayoutEffect(() => {
    idRef.current = friendshipId
  }, [friendshipId])
  const [prevFriendshipId, setPrevFriendshipId] = useState(friendshipId)
  if (prevFriendshipId !== friendshipId) {
    setPrevFriendshipId(friendshipId)
    setFriendship(null)
    setActivity([])
    setFriendshipLoading(true)
    setActivityLoading(true)
    setFriendshipError(null)
    setActivityError(null)
  }

  const loadFriendship = useCallback(async () => {
    const id = friendshipId
    try {
      setFriendshipLoading(true)
      setFriendshipError(null)
      const { friendship: f } = await api.getFriendship(id)
      if (idRef.current !== id) return
      setFriendship(f)
    } catch (err) {
      if (idRef.current !== id) return
      setFriendshipError(
        err instanceof ApiError && (err.status === 404 || err.status === 403)
          ? 'notfound'
          : 'failed',
      )
    } finally {
      if (idRef.current === id) setFriendshipLoading(false)
    }
  }, [friendshipId])

  const loadActivity = useCallback(async () => {
    const id = friendshipId
    try {
      setActivityLoading(true)
      setActivityError(null)
      const act = await api.getActivity(id, true)
      if (idRef.current !== id) return
      setActivity(act.activity)
    } catch (err) {
      if (idRef.current !== id) return
      setActivityError(
        err instanceof Error ? err.message : 'Failed to load activity',
      )
    } finally {
      if (idRef.current === id) setActivityLoading(false)
    }
  }, [friendshipId])

  useEffect(() => {
    if (!user || !friendshipId) return
    loadFriendship()
    loadActivity()
  }, [user, friendshipId, loadFriendship, loadActivity])

  // Background freshness: entries added on the other device show up within
  // ~10s (and instantly on app refocus). Silent — never toggles spinners.
  const refresh = useCallback(() => {
    const id = friendshipId
    if (!user || !id) return
    void api
      .getActivity(id, true)
      .then((act) => {
        if (idRef.current !== id) return
        setActivity(act.activity)
      })
      .catch(() => {
        // Background refresh — ignore transient failures silently.
      })
  }, [user, friendshipId])
  useFriendshipEvents(user ? friendshipId : undefined, refresh)
  useAutoRefresh(refresh, 30_000)

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="space-y-6">
          <Skeleton width="30%" height="32px" />
          <div className="flex items-center gap-3">
            <Skeleton className="shrink-0" width="48px" height="48px" radius="full" />
            <div className="space-y-2">
              <Skeleton width="60%" height="32px" />
              <Skeleton width="80%" height="20px" />
            </div>
          </div>
          <div className="space-y-3">
            <Skeleton width="100%" height="80px" />
            <Skeleton width="100%" height="80px" />
            <Skeleton width="100%" height="80px" />
          </div>
        </div>
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (!friendship) {
    if (friendshipLoading) {
      return (
        <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10" aria-hidden="true">
          <div className="space-y-6">
            <Skeleton width="120px" height="32px" />
            <div className="flex items-center gap-3">
              <Skeleton className="shrink-0" width="48px" height="48px" radius="full" />
              <div className="space-y-2">
                <Skeleton width="60%" height="32px" />
                <Skeleton width="80%" height="20px" />
              </div>
            </div>
            <div className="space-y-3">
              <Skeleton width="100%" height="80px" />
              <Skeleton width="100%" height="80px" />
              <Skeleton width="100%" height="80px" />
            </div>
          </div>
        </main>
      )
    }
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        {friendshipError === 'notfound' ? (
          <p className="text-sm text-[#8e4236]" role="alert">
            Friendship not found or not accessible.
          </p>
        ) : (
          <>
            <p className="text-sm text-[#8e4236]" role="alert">
              Couldn&apos;t load this ledger. Check your connection and try
              again.
            </p>
            <button
              type="button"
              onClick={() => void loadFriendship()}
              className="mt-3 rounded-xl bg-[#d7ef91] px-4 py-2.5 text-sm font-bold text-[#20231d] transition hover:bg-[#c8e47a] active:scale-[.98]"
            >
              Try again
            </button>
          </>
        )}
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Friends
        </Link>
      </main>
    )
  }

  const friend = friendship.friend

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <Link
        to={`/friends/${friendshipId}`}
        aria-label="Back to friend"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {friend.name}
      </Link>

      <header className="mt-4 flex items-center gap-4 rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5">
        <Avatar name={friend.name} size="lg" />
        <div className="min-w-0">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            Your shared story
          </p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-[-0.04em] text-[#20231d] sm:text-3xl">
            Activity with {friend.name}
          </h1>
          <p className="mt-0.5 truncate text-sm text-[#73766d]">{friend.email}</p>
        </div>
      </header>

      <section className="mt-6">
        <div className="mb-3">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            Every split, settled
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em] text-[#20231d]">
            Recent activity
          </h2>
        </div>
        <div className="mt-3">
          {activityLoading ? (
            <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5" aria-hidden="true">
              <div className="space-y-4">
                <Skeleton width="85%" height="16px" />
                <Skeleton width="65%" height="16px" />
                <Skeleton width="75%" height="16px" />
                <Skeleton width="55%" height="16px" />
              </div>
            </div>
          ) : activityError ? (
            <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] px-4 py-7 text-center">
              <p className="text-sm text-[#8e4236]" role="alert">
                Couldn&apos;t load activity — check your connection.
              </p>
              <button
                type="button"
                onClick={() => void loadActivity()}
                className="mt-3 rounded-xl bg-[#d7ef91] px-4 py-2.5 text-xs font-bold text-[#20231d] transition hover:bg-[#c8e47a] active:scale-[.98]"
              >
                Try again
              </button>
            </div>
          ) : activity.length === 0 ? (
            <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-6">
              <EmptyState
                icon={Clock}
                title="No activity yet"
                hint="Expenses and repayments will show up here."
              />
            </div>
          ) : (
            <ActivityList activity={activity} me={user} friend={friend} />
          )}
        </div>
      </section>
    </main>
  )
}
