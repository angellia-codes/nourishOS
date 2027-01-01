import type { Employee, StockMovement } from '@/types'

export interface EmployeeCostRow {
  employeeId: string
  employeeName: string
  /** The employee's current outlet: issues are all stamped with the HR Store, not the outlet they work at. */
  outletId: string | null
  /** As recorded on their most recent issue in range. */
  departmentId: string | null
  quantity: number
  totalCost: number
  /** Every issue behind the totals, newest first. */
  issues: StockMovement[]
}

export interface EmployeeCostFilters {
  search?: string
  outletId?: string
  departmentId?: string
  itemId?: string
  periodMonth?: string
}

/**
 * What each employee was issued and what it cost, one row per person, highest
 * cost first. Cost is the unit cost at the time of issue. Issues only: a
 * return records no employee, so it can't be taken off anyone's total.
 * Keep runtime imports out of this file; functions/test loads it directly.
 */
export function buildEmployeeCostRows(
  movements: StockMovement[],
  employees: Pick<Employee, 'id' | 'outletId'>[],
  filters: EmployeeCostFilters = {},
): EmployeeCostRow[] {
  const outletByEmployee = new Map(employees.map((e) => [e.id, e.outletId]))
  const search = filters.search?.trim().toLowerCase()
  const rows = new Map<string, EmployeeCostRow>()

  const newestFirst = [...movements].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  for (const movement of newestFirst) {
    const employeeId = movement.issuedToEmployeeId
    if (movement.isVoided || movement.movementType !== 'issue' || !employeeId) continue
    const outletId = outletByEmployee.get(employeeId) ?? null
    if (filters.outletId && outletId !== filters.outletId) continue
    if (filters.departmentId && movement.issuedToDepartmentId !== filters.departmentId) continue
    if (filters.itemId && movement.itemId !== filters.itemId) continue
    if (filters.periodMonth && movement.createdAt.slice(0, 7) !== filters.periodMonth) continue

    let row = rows.get(employeeId)
    if (!row) {
      row = {
        employeeId,
        employeeName: movement.issuedToEmployeeName ?? employeeId,
        outletId,
        departmentId: movement.issuedToDepartmentId,
        quantity: 0,
        totalCost: 0,
        issues: [],
      }
      rows.set(employeeId, row)
    }
    row.quantity += Math.abs(movement.quantityDelta)
    row.totalCost += Math.abs(movement.totalCost)
    row.issues.push(movement)
  }

  return Array.from(rows.values())
    .filter((row) => !search || row.employeeName.toLowerCase().includes(search))
    .sort((a, b) => b.totalCost - a.totalCost || a.employeeName.localeCompare(b.employeeName))
}
