import { useMemo } from 'react'
import { useAuthStore } from '@/store'
import { hasPermission, hasAnyPermission, hasAllPermissions } from '@/utils'

/** Memoized: `can` is listed in effect deps, and a new function each render re-runs those reads forever. */
export function usePermissions() {
  const permissions = useAuthStore((s) => s.permissions)

  return useMemo(
    () => ({
      permissions,
      can: (permission: string) => hasPermission(permissions, permission),
      canAny: (required: string[]) => hasAnyPermission(permissions, required),
      canAll: (required: string[]) => hasAllPermissions(permissions, required),
    }),
    [permissions],
  )
}
