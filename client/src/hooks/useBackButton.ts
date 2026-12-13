import { useEffect } from 'react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * Android hardware back button:
 * - At `/` → exit the app
 * - Anywhere else → navigate back one history entry
 * No-op in browser dev (not a native platform).
 */
export function useBackButton() {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const handler = App.addListener('backButton', () => {
      if (pathname === '/') {
        void App.exitApp()
      } else {
        navigate(-1)
      }
    })

    return () => {
      void handler.then((h) => h.remove())
    }
  }, [pathname, navigate])
}
