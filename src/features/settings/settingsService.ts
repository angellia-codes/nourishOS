import { callFunction } from '@/services/api'
import { getDocument } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type { RoleDocument } from '@/types'

export function getRole(roleId: string): Promise<RoleDocument | null> {
  return getDocument<RoleDocument>(COLLECTIONS.ROLES, roleId)
}

/** `employeeDepartments` is missing from the answer until the updated function is deployed. */
export function updateRolePermissions(
  roleId: string,
  permissions: string[],
  employeeDepartments: string[],
): Promise<{ roleId: string; permissions: string[]; employeeDepartments?: string[] }> {
  return callFunction('updateRolePermissions', { roleId, permissions, employeeDepartments })
}
