import { Navigate, Outlet } from 'react-router-dom'
import { useAuth, usePermissions } from '@/hooks'
import { ROUTES } from '@/constants'
import { Spinner } from '@/components/ui'
import { useAuthStore } from '@/store'

interface RoleRouteProps {
  permission?: string
  anyOf?: string[]
  /** Role allow-list, for gating a whole module rather than one action. */
  roles?: string[]
}

export function RoleRoute({ permission, anyOf, roles }: RoleRouteProps) {
  const { can, canAny } = usePermissions()
  const { profile } = useAuth()
  const permissionsLoaded = useAuthStore((s) => s.permissionsLoaded)

  // Permissions arrive after the profile. Without this wait, opening or
  // refreshing a permission-gated page always lands on Access Restricted.
  if (!roles && (permission || anyOf) && !permissionsLoaded) {
    return (
      <div className="flex justify-center p-12">
        <Spinner />
      </div>
    )
  }

  const allowed = roles
    ? profile != null && roles.includes(profile.roleId)
    : permission
      ? can(permission)
      : anyOf
        ? canAny(anyOf)
        : true

  if (!allowed) {
    return <Navigate to={ROUTES.UNAUTHORIZED} replace />
  }

  return <Outlet />
}
