import { useEffect } from 'react'
import { RouterProvider } from 'react-router-dom'
import { ThemeProvider } from '@/contexts/ThemeProvider'
import { AuthProvider } from '@/contexts/AuthProvider'
import { ErrorBoundary, Toaster } from '@/components/shared'
import { router } from '@/routes'

/**
 * App shell only — composes providers and mounts the router. No business
 * logic, no feature UI.
 *
 * ErrorBoundary wraps AuthProvider so a crash anywhere in auth wiring or
 * routing still gets a styled fallback instead of a blank white screen.
 * Toaster is a sibling to the router (not nested inside a route) so it
 * survives navigation.
 */
function App() {
  // A tapped push notification, sent by public/push-sw.js when the app is already open.
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = ({ data }: MessageEvent) => {
      if (data?.type === 'OPEN_URL') void router.navigate(data.url)
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])

  return (
    <ThemeProvider>
      <ErrorBoundary>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ErrorBoundary>
      <Toaster />
    </ThemeProvider>
  )
}

export default App
