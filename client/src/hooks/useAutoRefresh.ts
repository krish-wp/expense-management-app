import { useEffect, useRef } from 'react'

/**
 * Keeps on-screen data fresh without user action:
 *   - refetches on an interval while the tab/app is visible
 *   - refetches immediately when the window regains focus (e.g. switching
 *     back to the app from WhatsApp on mobile)
 *
 * Pass a `refresh` that updates state silently — no spinners, no toasts —
 * so background refreshes never flash the UI or spam error messages.
 * Pages that mutate data should discard responses whose fetch began before
 * their last local mutation (see `startedAt < stamp` guards), so a stale
 * snapshot can't undo what the user just saved.
 */
export function useAutoRefresh(refresh: () => void, intervalMs = 10_000): void {
  const refreshRef = useRef(refresh)
  useEffect(() => {
    refreshRef.current = refresh
  })

  useEffect(() => {
    const run = () => {
      if (document.visibilityState === 'visible') refreshRef.current()
    }
    const timer = setInterval(run, intervalMs)
    window.addEventListener('focus', run)
    document.addEventListener('visibilitychange', run)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', run)
      document.removeEventListener('visibilitychange', run)
    }
  }, [intervalMs])
}
