import { useMemo } from 'react'
import { HR_REPORT_ROLES, PERMISSIONS } from '@/constants'
import { useAuthStore } from '@/store'
import { hasPermission } from '@/utils'

/**
 * RBAC.md §8 — the departments whose employees the signed-in user may read:
 * their own, plus the ones ticked for their role in Settings > Roles &
 * Permissions. `null` means every department (HR and above). Mirrors the
 * /employees rule, which denies a query that reaches further than this.
 * Memoized, so it is safe in an effect's deps.
 */
export function useEmployeeScope(): string[] | null {
  const roleId = useAuthStore((s) => s.profile?.roleId)
  const ownDepartment = useAuthStore((s) => s.profile?.departmentId)
  const permissions = useAuthStore((s) => s.permissions)
  const ticked = useAuthStore((s) => s.employeeDepartments)

  return useMemo(() => {
    if (HR_REPORT_ROLES.some((role) => role === roleId)) return null
    const extra = hasPermission(permissions, PERMISSIONS.EMPLOYEES_READ) ? ticked : []
    return [...new Set([ownDepartment, ...extra])].filter((id): id is string => Boolean(id))
  }, [roleId, ownDepartment, permissions, ticked])
}
