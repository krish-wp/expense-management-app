import { useEffect, useRef } from 'react'
import { api, ApiError } from '../api'

export function useFriendshipEvents(
  friendshipId: string | null | undefined,
  onUpdate: () => void,
) {
  const onUpdateRef = useRef(onUpdate)
  useEffect(() => {
    onUpdateRef.current = onUpdate
  }, [onUpdate])

  useEffect(() => {
    if (friendshipId === undefined) return
    const activeFriendshipId = friendshipId

    let stopped = false
    let retryTimer: number | undefined
    let retryDelay = 1000
    let controller: AbortController | undefined
    const lastEventIdRef = { current: null as string | null }

    async function connect() {
      const connectionController = new AbortController()
      controller = connectionController
      try {
        await api.streamFriendshipUpdates(
          activeFriendshipId,
          () => onUpdateRef.current(),
          connectionController.signal,
          lastEventIdRef,
        )
        retryDelay = 1000
      } catch (error) {
        if (stopped || connectionController.signal.aborted) return
        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 404)
        ) {
          console.warn('Realtime updates are unavailable for this session')
          return
        }
        console.warn('Realtime connection lost; retrying')
        retryDelay = Math.min(retryDelay * 2, 15_000)
      }

      if (!stopped) {
        retryTimer = window.setTimeout(connect, retryDelay)
      }
    }

    void connect()
    return () => {
      stopped = true
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      controller?.abort()
    }
  }, [friendshipId])
}
