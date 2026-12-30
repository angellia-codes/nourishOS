import { useMemo } from 'react'
import { GROUP_ROLES, HR_REPORT_ROLES, PERMISSIONS } from '@/constants'
import { useAuthStore } from '@/store'
import type { EmployeeScope } from '@/types'
import { hasPermission } from '@/utils'

/**
 * RBAC.md §8 — whose employee records the signed-in user may read: their own
 * department at their own outlet, plus the departments and outlets ticked for
 * their role in Settings > Roles & Permissions. `null` means everyone (HR and
 * above). Mirrors the /employees rule, which denies a query that reaches
 * further than this. Memoized, so it is safe in an effect's deps.
 */
export function useEmployeeScope(): EmployeeScope | null {
  const roleId = useAuthStore((s) => s.profile?.roleId)
  const ownDepartment = useAuthStore((s) => s.profile?.departmentId)
  const ownOutlet = useAuthStore((s) => s.profile?.outletId)
  const permissions = useAuthStore((s) => s.permissions)
  const departments = useAuthStore((s) => s.employeeDepartments)
  const outlets = useAuthStore((s) => s.employeeOutlets)

  return useMemo(() => {
    if (HR_REPORT_ROLES.some((role) => role === roleId)) return null
    const canRead = hasPermission(permissions, PERMISSIONS.EMPLOYEES_READ)
    const merge = (own: string | undefined, ticked: string[]) =>
      [...new Set([own, ...(canRead ? ticked : [])])].filter((id): id is string => Boolean(id))
    const everyOutlet = GROUP_ROLES.some((role) => role === roleId) || (canRead && outlets.includes('all'))
    return { departmentIds: merge(ownDepartment, departments), outletIds: everyOutlet ? null : merge(ownOutlet, outlets) }
  }, [roleId, ownDepartment, ownOutlet, permissions, departments, outlets])
}
