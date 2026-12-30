import { callFunction } from '@/services/api'
import { getDocument, queryDocuments, subscribeToCollection, where, orderBy } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type {
  BloodType,
  ContractType,
  DisciplinaryType,
  EmergencyContactRelationship,
  EmploymentStatus,
  Gender,
  MaritalStatus,
  ProbationStatus,
  Religion,
  TaxStatus,
  TshirtSize,
} from '@/constants/hr'
import type { Employee, EmployeeActivity, EmployeeCompensation, EmployeeScope } from '@/types'
import type { QueryConstraint, Unsubscribe } from '@/services/firestore'

export interface CreateEmployeeInput {
  fullName: string
  gender: Gender
  birthDate: string
  birthPlace?: string
  bloodType?: BloodType
  maritalStatus?: MaritalStatus
  tshirtSize?: TshirtSize
  nationalId?: string
  taxNumber?: string
  religion?: Religion
  phone: string
  email: string
  address?: string
  permanentAddress?: string
  domicileAddress?: string
  emergencyContactName?: string
  emergencyContactPhone?: string
  emergencyContactAddress?: string
  emergencyContactRelationship?: EmergencyContactRelationship
  emergencyContactRelationshipOther?: string
  motherName?: string
  bpjsTk?: string
  bpjsKesehatan?: string
  personalTaxStatus?: TaxStatus
  position: string
  departmentId: string
  outletId: string
  managerId?: string
  employmentStatus: EmploymentStatus
  joinDate: string
  probationMonths: number
  contractType: ContractType
  contractStartDate?: string
  contractEndDate?: string
  disciplinaryType?: DisciplinaryType
  disciplinaryStartPeriod?: string
  disciplinaryEndPeriod?: string
  recognitionType?: string
  recognitionPeriod?: string
  /**
   * Set when the form was opened from an onboarding checklist
   * (/hr/employees/new?candidateId=…). The server links the new employee back
   * to the candidate and its checklist.
   */
  candidateId?: string
}

export interface CreateEmployeeResult {
  employeeId: string
  /** Server-allocated, e.g. "N-0042" — never chosen by the client. */
  employeeNumber: string
}

export function createEmployee(input: CreateEmployeeInput): Promise<CreateEmployeeResult> {
  return callFunction('createEmployee', input)
}

export interface ImportEmployeeRow {
  employee: CreateEmployeeInput
  /** Optional — only saved server-side if the caller holds employees.readSensitive. */
  compensation?: UpdateEmployeeCompensationInput
}

export interface ImportEmployeeRowResult {
  index: number
  success: boolean
  employeeId?: string
  employeeNumber?: string
  error?: string
  /** Employee was created but its compensation failed to save (bad number, etc.). */
  compensationError?: string
}

/** Bulk create — HR_OPERATIONS.md §9.1-F12. Partial success: a bad row is reported, not thrown. */
export function importEmployees(rows: ImportEmployeeRow[]): Promise<{ results: ImportEmployeeRowResult[] }> {
  return callFunction('importEmployees', { rows })
}

/** Server whitelists updatable fields; employeeNumber (see changeEmployeeNumber) and separation state are rejected. */
export function updateEmployee(
  employeeId: string,
  updates: Partial<CreateEmployeeInput> & { managerId?: string | null; probationStatus?: ProbationStatus | null },
): Promise<{ employeeId: string }> {
  return callFunction('updateEmployee', { employeeId, updates })
}

/**
 * Soft-delete (E01-US03) — resignation date, reason and last working date are
 * mandatory server-side. Also the offboarding trigger: the returned
 * offboardingChecklistId is employee-onboarding-exit-checklist.md §5's OUT
 * checklist, generated in the same call.
 */
export function archiveEmployee(
  employeeId: string,
  resignationDate: string,
  resignationReason: string,
  lastWorkingDate: string,
): Promise<{ employeeId: string; offboardingChecklistId: string }> {
  return callFunction('archiveEmployee', { employeeId, resignationDate, resignationReason, lastWorkingDate })
}

export interface ChangeEmployeeNumberInput {
  employeeId: string
  /**
   * The new number, e.g. 'N-0087'. Omit it and the server allocates the next
   * free number for the employee's current employment status — the promotion
   * case, where a Daily Worker's DW- number has to become an N- one.
   */
  employeeNumber?: string
  reason?: string
}

/**
 * HR_OPERATIONS.md 9.1-F02 — the number is allocated from the employment
 * status at hire, so a promotion/demotion between statuses (or a migration
 * typo) leaves it wrong. Super Admin / Jr. HR Manager / HR & General Admin
 * only; the server re-checks the role and the uniqueness of the new number.
 */
export function changeEmployeeNumber(
  input: ChangeEmployeeNumberInput,
): Promise<{ employeeId: string; employeeNumber: string }> {
  return callFunction('changeEmployeeNumber', input)
}

/** Undoes archiveEmployee — restores active headcount status. */
export function unarchiveEmployee(employeeId: string, reason?: string): Promise<{ employeeId: string }> {
  return callFunction('unarchiveEmployee', { employeeId, reason })
}

export function getEmployee(employeeId: string): Promise<Employee | null> {
  return getDocument<Employee>(COLLECTIONS.EMPLOYEES, employeeId)
}

export interface UpdateEmployeeCompensationInput {
  basicSalary: number
  positionAllowance?: number
  phoneAllowance?: number
  transportationAllowance?: number
  bankAccountName?: string
  bankAccountNumber?: string
}

/** §12.1 — hrManager/superAdmin only; firestore.rules gates the read half. */
export function updateEmployeeCompensation(employeeId: string, input: UpdateEmployeeCompensationInput): Promise<void> {
  return callFunction('updateEmployeeCompensation', { employeeId, ...input })
}

export function getEmployeeCompensation(employeeId: string): Promise<EmployeeCompensation | null> {
  return getDocument<EmployeeCompensation>(`${COLLECTIONS.EMPLOYEES}/${employeeId}/compensation`, 'current')
}

export interface EmployeeAuditLogEntry {
  id: string
  timestamp: string
  eventType: string
  action: string
  userName: string
  previousValues: Record<string, unknown> | null
  newValues: Record<string, unknown> | null
}

/** auditLogs is closed to direct client reads — this is the one narrow, read-only exception (9.1-F07/F15). */
export function getEmployeeAuditLog(employeeId: string): Promise<{ entries: EmployeeAuditLogEntry[] }> {
  return callFunction('getEmployeeAuditLog', { employeeId })
}

/**
 * Live full roster ordered by name. At the org's scale (~180 heads,
 * HR_OPERATIONS.md NFR-S01 caps design at 500) one subscription + client-side
 * search/filtering comfortably beats the ≤1s search target without composite
 * indexes per filter combination.
 */
export function subscribeToEmployees(
  onChange: (employees: Employee[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<Employee>(COLLECTIONS.EMPLOYEES, [orderBy('fullName', 'asc')], onChange, onError)
}

/**
 * RBAC.md §8 — the filters that cover a scope, one set per query. Each names
 * one department and one outlet with `==`, because firestore.rules denies a
 * query it can't prove stays inside the scope.
 */
export function employeeScopeFilters({ departmentIds, outletIds }: EmployeeScope): QueryConstraint[][] {
  return departmentIds.flatMap((departmentId) => {
    const department = where('departmentId', '==', departmentId)
    return outletIds ? outletIds.map((outletId) => [department, where('outletId', '==', outletId)]) : [[department]]
  })
}

/**
 * The roster a user may see: everyone when `scope` is null, otherwise what
 * useEmployeeScope() returned. Reports once every query has answered, so the
 * list never shows partial.
 */
export function subscribeToEmployeesInScope(
  scope: EmployeeScope | null,
  onChange: (employees: Employee[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  if (scope === null) return subscribeToEmployees(onChange, onError)
  const queries = employeeScopeFilters(scope)
  if (queries.length === 0) {
    onChange([])
    return () => undefined
  }

  const answers = new Map<number, Employee[]>()
  const unsubscribes = queries.map((filters, index) =>
    subscribeToCollection<Employee>(
      COLLECTIONS.EMPLOYEES,
      filters,
      (rows) => {
        answers.set(index, rows)
        if (answers.size < queries.length) return
        onChange([...answers.values()].flat().sort((a, b) => a.fullName.localeCompare(b.fullName)))
      },
      onError,
    ),
  )
  return () => unsubscribes.forEach((unsubscribe) => unsubscribe())
}

/** One-shot active roster of one department, at the outlets the user may see. For pickers. */
export async function listActiveEmployeesInDepartment(departmentId: string, scope: EmployeeScope | null): Promise<Employee[]> {
  const queries = employeeScopeFilters({ departmentIds: [departmentId], outletIds: scope?.outletIds ?? null })
  const answers = await Promise.all(
    queries.map((filters) => queryDocuments<Employee>(COLLECTIONS.EMPLOYEES, [where('status', '==', 'active'), ...filters])),
  )
  return answers.flat().sort((a, b) => a.fullName.localeCompare(b.fullName))
}

/** Chronological timeline for one employee's profile (HR.md §13), newest first. */
export function subscribeToEmployeeActivities(
  employeeId: string,
  onChange: (activities: EmployeeActivity[]) => void,
): Unsubscribe {
  return subscribeToCollection<EmployeeActivity>(
    COLLECTIONS.EMPLOYEE_ACTIVITIES,
    [where('employeeId', '==', employeeId), orderBy('createdAt', 'desc')],
    onChange,
  )
}

/** Cross-employee activity feed for the Employee Activity report — same scale reasoning as subscribeToEmployees. */
export function subscribeToAllEmployeeActivities(
  onChange: (activities: EmployeeActivity[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<EmployeeActivity>(
    COLLECTIONS.EMPLOYEE_ACTIVITIES,
    [orderBy('createdAt', 'desc')],
    onChange,
    onError,
  )
}
