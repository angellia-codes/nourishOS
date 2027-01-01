/**
 * Pure half of self-registration (no firebase-admin import, so functions/test
 * loads it directly). The registrant picks a position and their own name; the
 * RBAC role is worked out here, never taken from the client.
 */

/**
 * Position (POSITIONS.md §3) → RBAC role (RBAC.md §4). A position that is not
 * listed is its own role id, e.g. `waiter`, `headChef`, `securityGuard`.
 * Positions with no role of their own take the nearest one at or below them.
 */
const POSITION_ROLE: Record<string, string> = {
  groupGeneralManager: 'generalManager',
  groupBarManager: 'groupBeverageManager',
  barBack: 'barista',
  demiChefDePartie: 'demiChef',
  sousChefBaker: 'chefDePartieBaker',
  demiChefBaker: 'cookBaker',
  creativeMarketingManager: 'marketing',
  securitySupervisor: 'security',
  engineerMep: 'engineering',
  // The only non-manager role Engineering/POMEC has.
  publicAreaAttendant: 'engineering',
  juniorHrManager: 'hrManager',
  chiefAccounting: 'finance',
  apGeneralCashier: 'generalCashierAp',
  // Not generalCashierAp: that one can pay expenses.
  accountingAdmin: 'arIncomeAudit',
  purchasingManager: 'purchasing',
  wholefoodManager: 'wholefoodLeader',
}

/** Trainees and daily workers get their department's rank & file role. */
const ENTRY_ROLE: Record<string, string> = {
  fb_service: 'waiter',
  bar: 'barista',
  kitchen: 'cookHelper',
  central_kitchen: 'cookHelper',
}

export function roleForPosition(outletId: string, departmentId: string, position: string): string | null {
  if (position === 'trainee' || position === 'dailyWorker') {
    return outletId === 'the_bakery_kitchen' ? 'cookBaker' : (ENTRY_ROLE[departmentId] ?? null)
  }
  return POSITION_ROLE[position] ?? position
}

export interface RegistrationEmployee {
  id: string
  fullName: string
  employeeNumber: string
}

/** Name dropdown options, A to Z. The employee number shows only where two people share a name. */
export function nameOptions(employees: readonly RegistrationEmployee[]): { employeeId: string; label: string }[] {
  const key = (name: string) => name.trim().toLowerCase()
  const counts = new Map<string, number>()
  for (const { fullName } of employees) counts.set(key(fullName), (counts.get(key(fullName)) ?? 0) + 1)
  return employees
    .map(({ id, fullName, employeeNumber }) => ({
      employeeId: id,
      label: counts.get(key(fullName))! > 1 ? `${fullName.trim()} (${employeeNumber})` : fullName.trim(),
    }))
    .sort((a, b) => a.label.localeCompare(b.label))
}
