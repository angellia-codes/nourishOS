import { create } from 'zustand'
import type { User as FirebaseUser } from 'firebase/auth'
import type { UserProfile } from '@/types'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'

interface AuthState {
  firebaseUser: FirebaseUser | null
  profile: UserProfile | null
  /** True until the first Firestore profile snapshot arrives — separate from `status`, which only reflects the Firebase Auth check. */
  profileLoading: boolean
  /** The profile read failed (usually offline), so a null `profile` says nothing about whether the account has one. */
  profileFailed: boolean
  permissions: string[]
  /** The role's extra departments and outlets for employee reads (RBAC.md §8). Read them through useEmployeeScope. */
  employeeDepartments: string[]
  employeeOutlets: string[]
  /** False until the role document has been read, which happens after the profile arrives, so an empty `permissions` doesn't yet mean none. */
  permissionsLoaded: boolean
  status: AuthStatus
  /** Set when profile exists but status !== 'active' (AUTHENTICATION.md §7/§22), or on a load failure. */
  error: string | null

  setFirebaseUser: (user: FirebaseUser | null) => void
  setProfile: (profile: UserProfile | null) => void
  setProfileLoading: (loading: boolean) => void
  setProfileFailed: (failed: boolean) => void
  setPermissions: (permissions: string[], employeeDepartments?: string[], employeeOutlets?: string[]) => void
  setStatus: (status: AuthStatus) => void
  setError: (error: string | null) => void
  reset: () => void
}

const initialState = {
  firebaseUser: null,
  profile: null,
  profileLoading: true,
  profileFailed: false,
  permissions: [] as string[],
  employeeDepartments: [] as string[],
  employeeOutlets: [] as string[],
  permissionsLoaded: false,
  status: 'loading' as AuthStatus,
  error: null as string | null,
}

/**
 * Deliberately holds no Firebase listener logic itself — see
 * src/contexts/AuthProvider.tsx for the onAuthStateChanged /
 * subscribeToDocument wiring. Kept separate so any component can read auth
 * state without needing Context, per src/store/README.md.
 */
export const useAuthStore = create<AuthState>((set) => ({
  ...initialState,
  setFirebaseUser: (firebaseUser) =>
    set((state) => ({
      firebaseUser,
      // A newly signed-in uid has no profile yet: AuthProvider's subscription
      // effect only runs on the render *after* this update, and on a cold load
      // it has already flipped profileLoading to false for the null user. Mark
      // the fetch pending in the same update that flips status to
      // 'authenticated', or ProtectedRoute sees "authenticated, not loading, no
      // profile" for one render and bounces a deep link to /register (and from
      // there to the dashboard). Same uid keeps the current flag so a token
      // refresh, which re-fires onAuthStateChanged without changing the deps of
      // that effect, can't strand the app on the spinner.
      profileLoading: firebaseUser ? state.firebaseUser?.uid !== firebaseUser.uid || state.profileLoading : false,
      permissionsLoaded: state.firebaseUser?.uid === firebaseUser?.uid && state.permissionsLoaded,
    })),
  setProfile: (profile) => set({ profile }),
  setProfileLoading: (profileLoading) => set({ profileLoading }),
  setProfileFailed: (profileFailed) => set({ profileFailed }),
  setPermissions: (permissions, employeeDepartments = [], employeeOutlets = []) =>
    set({ permissions, employeeDepartments, employeeOutlets, permissionsLoaded: true }),
  setStatus: (status) => set({ status }),
  setError: (error) => set({ error }),
  reset: () => set(initialState),
}))
