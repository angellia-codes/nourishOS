import { useAuthStore } from '@/store'
import { CALENDAR_FULL_ACCESS_ROLES, PERMISSIONS } from '@/constants'
import { hasPermission } from '@/utils'
import type { CalendarScope } from './calendarService'

/**
 * Whose events the signed-in user may list — HR_OPERATIONS.md §7.2. 'all' for
 * the executive roles and anyone with Calendar > Manage ticked; everyone else
 * gets their uid, meaning the events they are invited to or scheduled. Mirrors
 * the /calendarEvents rule. `null` until the role's permissions have loaded.
 */
export function useCalendarScope(): CalendarScope | null {
  const uid = useAuthStore((s) => s.profile?.uid)
  const roleId = useAuthStore((s) => s.profile?.roleId)
  const permissions = useAuthStore((s) => s.permissions)
  const permissionsLoaded = useAuthStore((s) => s.permissionsLoaded)

  if (CALENDAR_FULL_ACCESS_ROLES.some((role) => role === roleId)) return 'all'
  if (!uid || !permissionsLoaded) return null
  return hasPermission(permissions, PERMISSIONS.CALENDAR_MANAGE) ? 'all' : uid
}
