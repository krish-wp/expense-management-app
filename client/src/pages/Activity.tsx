import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, Clock } from 'lucide-react'
import {
  api,
  type ActivityItem,
  type Friendship,
} from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { ActivityList } from '../components/ActivityList'
import { EmptyState } from '../components/EmptyState'
import { Skeleton } from '../components/Skeleton'
import { useToast } from '../components/Toast'
import { useAutoRefresh } from '../hooks/useAutoRefresh'
import { useFriendshipEvents } from '../hooks/useFriendshipEvents'

export function Activity() {
  const { friendshipId = '' } = useParams()
  const { user, loading } = useAuth()
  const { showToast } = useToast()

  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [friendshipLoading, setFriendshipLoading] = useState(true)
  const [activityLoading, setActivityLoading] = useState(true)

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
  }

  const loadFriendship = useCallback(async () => {
    const id = friendshipId
    try {
      setFriendshipLoading(true)
      const { friendship: f } = await api.getFriendship(id)
      if (idRef.current !== id) return
      setFriendship(f)
    } catch (err) {
      if (idRef.current !== id) return
      showToast('error', err instanceof Error ? err.message : 'Failed to load friendship')
    } finally {
      if (idRef.current === id) setFriendshipLoading(false)
    }
  }, [friendshipId, showToast])

  const loadActivity = useCallback(async () => {
    const id = friendshipId
    try {
      setActivityLoading(true)
      const act = await api.getActivity(id, true)
      if (idRef.current !== id) return
      setActivity(act.activity)
    } catch (err) {
      if (idRef.current !== id) return
      showToast('error', err instanceof Error ? err.message : 'Failed to load activity')
    } finally {
      if (idRef.current === id) setActivityLoading(false)
    }
  }, [friendshipId, showToast])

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
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-20">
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
        <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-20" aria-hidden="true">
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
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-20">
        <p className="text-sm text-red-700" role="alert">
          Friendship not found or not accessible.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Friends
        </Link>
      </main>
    )
  }

  const friend = friendship.friend

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-20">
      <Link
        to={`/friends/${friendshipId}`}
        aria-label="Back to friend"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {friend.name}
      </Link>

      <div className="mt-6 flex items-center gap-3">
        <Avatar name={friend.name} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-xl sm:text-2xl font-bold tracking-tight text-wrap-pretty">
            Activity with {friend.name}
          </h1>
          <p className="truncate text-sm text-neutral-500">{friend.email}</p>
        </div>
      </div>

      <section className="mt-6">
        <h2 className="text-sm font-semibold text-neutral-500 text-wrap-pretty">
          Activity
        </h2>
        <div className="mt-3">
          {activityLoading ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-4 shadow-card" aria-hidden="true">
              <div className="space-y-4">
                <Skeleton width="85%" height="16px" />
                <Skeleton width="65%" height="16px" />
                <Skeleton width="75%" height="16px" />
                <Skeleton width="55%" height="16px" />
              </div>
            </div>
          ) : activity.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-card">
              <EmptyState
                icon={Clock}
                title="No activity yet"
                hint="Expenses and repayments will show up here."
              />
            </div>
          ) : (
            <ActivityList
              activity={activity}
              me={user}
              friend={friend}
              onSettleChange={() => {
                void loadActivity()
              }}
            />
          )}
        </div>
      </section>
    </main>
  )
}
