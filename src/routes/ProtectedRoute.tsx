import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks'
import { ROUTES } from '@/constants'
import { LoadError } from '@/components/shared'
import { Spinner } from '@/components/ui'

/**
 * AuthProvider already blocks on the initial Firebase check with a
 * full-screen loader, so by the time this renders, status is never
 * 'loading' — only 'authenticated' or 'unauthenticated'. This component
 * handles what happens once that's known.
 */
export function ProtectedRoute() {
  const { status, profile, profileFailed, loading, error, isAuthenticated } = useAuth()
  const location = useLocation()

  if (status === 'unauthenticated') {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />
  }

  // Session exists, but the Firestore profile fetch (or role/permissions
  // fetch) hasn't resolved yet — wait rather than redirect prematurely.
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner />
      </div>
    )
  }

  // The profile couldn't be read, so we don't know whether there is one. An
  // installed app opened offline lands here; it must not send an existing
  // employee to registration.
  if (!profile && profileFailed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <LoadError failure="failed" onRetry={() => window.location.reload()} className="max-w-sm" />
      </div>
    )
  }

  // Signed in with no profile at all — a first-time account, not a rejected
  // one. Send them to registration rather than a dead-end "access restricted"
  // screen (AUTHENTICATION.md §5 deviation, see RegisterPage).
  if (!profile) {
    return <Navigate to={ROUTES.REGISTER} replace />
  }

  // Profile exists but isn't active (suspended, pending, terminated) — that
  // is a real denial and registering again wouldn't change it.
  if (!isAuthenticated) {
    return <Navigate to={ROUTES.UNAUTHORIZED} state={{ reason: error }} replace />
  }

  return <Outlet />
}
