import type { Role } from '@/constants/roles'
import type { BaseDocument } from './firestore.types'

/** roles/{roleId} — RBAC.md §16. Written once at first claim by registerUser, editable via Settings > Roles & Permissions. */
export interface RoleDocument extends BaseDocument {
  name: string
  description: string
  permissions: string[]
  /** RBAC.md §8 — departments whose employees this role sees besides the user's own. Needs employees.read. */
  employeeDepartments?: string[]
  /** RBAC.md §8 — outlets besides the user's own, or ['all']. Needs employees.read. */
  employeeOutlets?: string[]
}

/** Whose employee records a user may read. `outletIds` null means every outlet. */
export interface EmployeeScope {
  departmentIds: string[]
  outletIds: string[] | null
}

export interface UserProfile {
  uid: string
  email: string
  displayName: string
  photoURL?: string
  employeeId?: string
  roleId: Role
  departmentId: string
  outletId: string
  status: 'active' | 'inactive' | 'suspended' | 'terminated' | 'pending'
  theme?: 'light' | 'dark' | 'system'
  lastLogin?: string
}

/** Resolved permission set for the current session — computed from roleId, not stored per-user. */
export interface ResolvedPermissions {
  role: Role
  permissions: string[]
  outletId: string
  departmentId: string
  /** True for roles with cross-outlet visibility (Super Admin, Director, GM). Source: RBAC.md §7. */
  crossOutletAccess: boolean
}
