import { useEffect, type ReactNode } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { tx, txMap, useLang } from '@/lib/i18n'
import { unlinkBrowser } from '@/lib/push'
import { auth } from '@/services/firebase'
import { subscribeToDocument, getDocument } from '@/services/firestore'
import { COLLECTIONS, PERMISSIONS } from '@/constants'
import { useAuthStore } from '@/store'
import { Spinner } from '@/components/ui'
import type { RoleDocument, UserProfile } from '@/types'

/** AUTHENTICATION.md §22 error copy, keyed by account status. */
const ACCOUNT_STATUS_MESSAGES: Record<string, string> = txMap({
  inactive: 'Your account is inactive. Please contact HR.',
  suspended: 'Your account has been suspended.',
  terminated: 'Your account is no longer active.',
  pending: 'Your account is pending activation. Please contact HR.',
})

export function AuthProvider({ children }: { children: ReactNode }) {
  useLang()
  const firebaseUser = useAuthStore((s) => s.firebaseUser)
  const status = useAuthStore((s) => s.status)
  const setFirebaseUser = useAuthStore((s) => s.setFirebaseUser)
  const setProfile = useAuthStore((s) => s.setProfile)
  const setProfileLoading = useAuthStore((s) => s.setProfileLoading)
  const setProfileFailed = useAuthStore((s) => s.setProfileFailed)
  const setPermissions = useAuthStore((s) => s.setPermissions)
  const setStatus = useAuthStore((s) => s.setStatus)
  const setError = useAuthStore((s) => s.setError)
  const reset = useAuthStore((s) => s.reset)

  // Firebase session listener — fires once on mount with the persisted
  // session (or null), then again on every sign-in/sign-out.
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        void unlinkBrowser()
        reset()
        setStatus('unauthenticated')
        return
      }
      setFirebaseUser(user)
      setStatus('authenticated')
    })
    return unsubscribe
  }, [reset, setFirebaseUser, setStatus])

  // Live profile subscription — re-subscribes whenever the signed-in uid
  // changes. profileLoading covers this fetch specifically so consumers
  // (ProtectedRoute) never redirect before the real profile has arrived.
  useEffect(() => {
    if (!firebaseUser) {
      setProfile(null)
      setPermissions([])
      setProfileLoading(false)
      return
    }

    setProfileLoading(true)
    setProfileFailed(false)
    setError(null)

    const unsubscribe = subscribeToDocument<UserProfile>(
      COLLECTIONS.USERS,
      firebaseUser.uid,
      async (profile) => {
        setProfile(profile)
        setProfileFailed(false)
        setProfileLoading(false)

        if (!profile) {
          setError(tx('Your account is not authorized. Please contact HR.'))
          setPermissions([])
          return
        }

        if (profile.status !== 'active') {
          setError(ACCOUNT_STATUS_MESSAGES[profile.status] ?? tx('Your account cannot access NourishOS.'))
          setPermissions([])
          return
        }

        setError(null)
        // superAdmin always has every permission (functions/src/lib/rbac.ts
        // requirePermission bypasses the same way server-side) — the client
        // mirrors that instead of depending on roles/superAdmin's Firestore
        // doc staying in sync with every permission string ever added.
        if (profile.roleId === 'superAdmin') {
          setPermissions(Object.values(PERMISSIONS))
          return
        }
        try {
          const roleDoc = await getDocument<RoleDocument>(COLLECTIONS.ROLES, profile.roleId)
          setPermissions(roleDoc?.permissions ?? [], roleDoc?.employeeDepartments, roleDoc?.employeeOutlets)
        } catch {
          setPermissions([])
          setError(tx('Unable to load your permissions. Please refresh.'))
        }
      },
      () => {
        // Offline, the listener stays open and the callback above clears this.
        setProfileFailed(true)
        setProfileLoading(false)
        setError(tx('Unable to connect. Please try again.'))
      },
    )

    return unsubscribe
  }, [firebaseUser, setProfile, setProfileLoading, setProfileFailed, setPermissions, setError])

  // AUTHENTICATION.md §20: avoid a full-screen spinner except during initial authentication.
  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner />
      </div>
    )
  }

  return <>{children}</>
}
