import { useCallback, useEffect, useState } from 'react'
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

export function Activity() {
  const { friendshipId = '' } = useParams()
  const { user, loading } = useAuth()
  const { showToast } = useToast()

  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [activity, setActivity] = useState<ActivityItem[]>([])

  const loadFriendship = useCallback(async () => {
    try {
      const { friendship: f } = await api.getFriendship(friendshipId)
      setFriendship(f)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load friendship')
    }
  }, [friendshipId, showToast])

  const loadActivity = useCallback(async () => {
    try {
      const act = await api.getActivity(friendshipId)
      setActivity(act.activity)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load activity')
    }
  }, [friendshipId, showToast])

  useEffect(() => {
    if (!user || !friendshipId) return
    loadFriendship()
    loadActivity()
  }, [user, friendshipId, loadFriendship, loadActivity])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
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
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <h1 className="text-sm font-semibold tracking-tight text-red-700">
          Friendship not found
        </h1>
        <p className="mt-1 text-sm text-neutral-500" aria-live="polite">
          Friendship not found or not accessible.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Friends
        </Link>
      </main>
    )
  }

  const friend = friendship.friend

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-20">
      <Link
        to={`/friends/${friendshipId}`}
        aria-label="Back to friend"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {friend.name}
      </Link>

      <div className="mt-6 flex items-center gap-3">
        <Avatar name={friend.name} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight text-wrap-pretty">
            Activity with {friend.name}
          </h1>
          <p className="truncate text-sm text-neutral-500">{friend.email}</p>
        </div>
      </div>

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500 text-wrap-pretty">
          Activity
        </h2>
        <div className="mt-3">
          {activity.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white p-6 shadow-card">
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
