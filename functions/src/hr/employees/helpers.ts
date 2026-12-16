import { db, COLLECTIONS, AppError, newDocumentBaseFields, type AuthedUser } from '../../lib'
import { addDaysIso } from '../../lib/timestamps'

/**
 * HR.md §21: Join Date cannot be in the future — except HR may create the
 * record one day ahead (WITA) so it exists before the first day. Compares
 * YYYY-MM-DD strings against the business-timezone date, not the UTC clock.
 */
export function assertJoinDateNotTooFar(joinDate: string): void {
  if (joinDate > addDaysIso(1)) {
    throw new AppError('invalid-argument', 'joinDate cannot be more than 1 day in the future.')
  }
}

/** Mirrors src/constants/hr.ts (known frontend/functions duplication — keep in sync). */
export const EMPLOYMENT_STATUSES = ['PKWT', 'PKWTT', 'freelance', 'bod', 'dailyWorker', 'ojt'] as const
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number]

export const CONTRACT_TYPES = ['permanent', 'fixedTerm', 'daily'] as const
export type ContractType = (typeof CONTRACT_TYPES)[number]

export const GENDERS = ['male', 'female'] as const

/** Mirrors src/constants/hr.ts DISCIPLINARY_TYPE (known frontend/functions duplication — keep in sync). */
export const DISCIPLINARY_TYPES = ['coaching', 'verbalWarning', 'SP1', 'SP2', 'SP3', 'termination'] as const
export type DisciplinaryType = (typeof DISCIPLINARY_TYPES)[number]

/**
 * employee_communication.md §7 — the Employee Communication record lifecycle.
 * `open` is retained only for records written before the workflow existed; it
 * behaves like `active` with no validity window (see communicationExpiry.ts).
 */
export const COMMUNICATION_STATUSES = [
  'draft',
  'pendingApproval',
  'pendingEmployee',
  'active',
  'expired',
  'closed',
  'open',
] as const
export type CommunicationStatus = (typeof COMMUNICATION_STATUSES)[number]

/** §16 — receipt is not agreement, so `refused` still starts the validity clock. */
export const ACKNOWLEDGEMENT_STATUSES = ['pending', 'acknowledged', 'refused', 'unableToSign'] as const
export type AcknowledgementStatus = (typeof ACKNOWLEDGEMENT_STATUSES)[number]

/** §18 — no signature canvas exists in this app, so a drawn signature is not offered. */
export const SIGNATURE_METHODS = ['typedSignature', 'acknowledgement'] as const
export type SignatureMethod = (typeof SIGNATURE_METHODS)[number]

/** §11 — the Proposed Solution / Action categories. */
export const PROPOSED_ACTION_CATEGORIES = [
  'coaching',
  'retraining',
  'counseling',
  'followUpMeeting',
  'performanceImprovement',
  'scheduleAdjustment',
  'writtenWarning',
  'other',
] as const
export type ProposedActionCategory = (typeof PROPOSED_ACTION_CATEGORIES)[number]

/**
 * §13 — "Verbal Notification: valid for 3 months. Written Warning: valid for 6
 * months," counted from the acknowledgement date (§35 Rule 5). Coaching and
 * termination have no validity window: coaching is not a sanction and a
 * termination does not expire.
 *
 * Mirrors DISCIPLINARY_VALIDITY_DAYS in src/constants/hr.ts.
 *
 * ponytail: §13 wants these HR-configurable, and the per-record `validityDays`
 * override on the form is what delivers that. If the defaults themselves ever
 * need editing without a deploy, move this map into a
 * `systemSettings/communicationValidity` doc and read it here.
 */
export const DISCIPLINARY_VALIDITY_DAYS: Record<DisciplinaryType, number | null> = {
  coaching: null,
  verbalWarning: 90,
  SP1: 180,
  SP2: 180,
  SP3: 180,
  termination: null,
}

/** Mirrors src/constants/hr.ts RELIGION (known frontend/functions duplication — keep in sync). */
export const RELIGIONS = ['hindu', 'christian', 'catholic', 'islam', 'other'] as const
export type Religion = (typeof RELIGIONS)[number]

/** Mirrors src/constants/hr.ts PROBATION_STATUS (known frontend/functions duplication — keep in sync). */
export const PROBATION_STATUSES = ['pending', 'passed', 'failed', 'extended'] as const
export type ProbationStatus = (typeof PROBATION_STATUSES)[number]

/** Mirrors src/constants/hr.ts TAX_STATUS (known frontend/functions duplication — keep in sync). */
export const TAX_STATUSES = ['TK0', 'TK1', 'TK2', 'TK3', 'K0', 'K1', 'K2', 'K3'] as const
export type TaxStatus = (typeof TAX_STATUSES)[number]

/** Mirrors src/constants/hr.ts BLOOD_TYPE. */
export const BLOOD_TYPES = ['A', 'B', 'AB', 'O'] as const
export type BloodType = (typeof BLOOD_TYPES)[number]

/** Mirrors src/constants/hr.ts MARITAL_STATUS — deliberately 3 values, no "divorced". */
export const MARITAL_STATUSES = ['single', 'married', 'widowed'] as const
export type MaritalStatus = (typeof MARITAL_STATUSES)[number]

/** Mirrors src/constants/hr.ts TSHIRT_SIZE. */
export const TSHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const
export type TshirtSize = (typeof TSHIRT_SIZES)[number]

/** Mirrors src/constants/hr.ts EMERGENCY_CONTACT_RELATIONSHIP (welcome-portal.md §4.2). */
export const EMERGENCY_CONTACT_RELATIONSHIPS = [
  'spouse',
  'parents',
  'siblings',
  'children',
  'friends',
  'other',
] as const
export type EmergencyContactRelationship = (typeof EMERGENCY_CONTACT_RELATIONSHIPS)[number]

/** Mirrors src/constants/hr.ts ONBOARDING_STATUS (welcome-portal.md §3.4). */
export const ONBOARDING_STATUSES = ['invited', 'submitted', 'pendingVerification', 'verified'] as const
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number]

/** HR_OPERATIONS.md 9.1-F02: N- (PKWT/PKWTT/BOD/Freelance), DW- (Daily Worker), OJT-. */
/**
 * The prefix half of an employee number — HR_OPERATIONS.md 9.1-F02. Exported
 * because changeEmployeeNumber.ts validates a hand-entered number against the
 * same set that allocation draws from.
 */
export const EMPLOYEE_NUMBER_PREFIX: Record<EmploymentStatus, string> = {
  PKWT: 'N',
  PKWTT: 'N',
  freelance: 'N',
  bod: 'N',
  dailyWorker: 'DW',
  ojt: 'OJT',
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/** Validates a 'YYYY-MM-DD' civil-date string; throws invalid-argument otherwise. */
export function requireIsoDate(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value) || Number.isNaN(Date.parse(value))) {
    throw new AppError('invalid-argument', `${fieldName} must be a valid YYYY-MM-DD date.`)
  }
  return value
}

/** joinDate + probationMonths, calendar-safe (UTC, no time-of-day drift). */
export function calculateProbationEndDate(joinDate: string, probationMonths: number): string | null {
  if (probationMonths <= 0) return null
  const date = new Date(`${joinDate}T00:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + probationMonths)
  return date.toISOString().slice(0, 10)
}

/**
 * Next employee number for the status's prefix, e.g. N-0042 (M01-F02).
 * Sequences live in one systemSettings doc and are claimed inside a
 * transaction so concurrent hires can't collide.
 */
export async function allocateEmployeeNumber(employmentStatus: EmploymentStatus): Promise<string> {
  const prefix = EMPLOYEE_NUMBER_PREFIX[employmentStatus]
  const counterRef = db.collection(COLLECTIONS.SYSTEM_SETTINGS).doc('employeeNumberSequences')

  const next = await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef)
    const current = (snap.data()?.[prefix] as number | undefined) ?? 0
    const value = current + 1
    tx.set(counterRef, { [prefix]: value }, { merge: true })
    return value
  })

  return `${prefix}-${String(next).padStart(4, '0')}`
}

/**
 * Who may change an employee number after hire — mirrors
 * src/constants/roles.ts EMPLOYEE_NUMBER_EDITOR_ROLES (known
 * frontend/functions duplication — keep in sync). Deliberately narrower than
 * `employees.update`, which department-level HR flows also rely on.
 */
export const EMPLOYEE_NUMBER_EDITOR_ROLES: readonly string[] = ['superAdmin', 'hrManager', 'hrGeneralAdmin']

/** Every prefix allocation can produce, e.g. ['N', 'DW', 'OJT']. */
export const EMPLOYEE_NUMBER_PREFIXES: readonly string[] = Array.from(new Set(Object.values(EMPLOYEE_NUMBER_PREFIX)))

/** The shape allocateEmployeeNumber emits: PREFIX-NNNN, at least four digits. */
export const EMPLOYEE_NUMBER_PATTERN = new RegExp(`^(${EMPLOYEE_NUMBER_PREFIXES.join('|')})-\\d{4,}$`)

/**
 * Splits 'DW-0004' into its prefix and numeric half, or throws. The number is
 * parsed rather than kept as a string so the sequence high-water mark below
 * can compare it against the counter.
 */
export function parseEmployeeNumber(value: string): { prefix: string; sequence: number } {
  if (!EMPLOYEE_NUMBER_PATTERN.test(value)) {
    throw new AppError(
      'invalid-argument',
      `employeeNumber must look like ${EMPLOYEE_NUMBER_PREFIXES.join('-0001, ')}-0001.`,
    )
  }
  const [prefix, digits] = value.split('-')
  return { prefix, sequence: Number(digits) }
}

/**
 * Raises a prefix's counter so a hand-entered number can never be handed out
 * again by allocateEmployeeNumber. Without this, setting someone to N-0100
 * while the counter sits at 42 guarantees a duplicate 58 hires later.
 */
export async function raiseEmployeeNumberSequence(prefix: string, sequence: number): Promise<void> {
  const counterRef = db.collection(COLLECTIONS.SYSTEM_SETTINGS).doc('employeeNumberSequences')
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(counterRef)
    const current = (snap.data()?.[prefix] as number | undefined) ?? 0
    if (sequence > current) {
      tx.set(counterRef, { [prefix]: sequence }, { merge: true })
    }
  })
}

/**
 * HR.md §21 uniqueness, for the employee number specifically — an employee
 * number identifies a person on payslips, contracts and attendance imports,
 * so two records must never share one. Archived records count: their payslips
 * still exist.
 */
export async function assertEmployeeNumberUnique(employeeNumber: string, excludeId: string): Promise<void> {
  const snap = await db
    .collection(COLLECTIONS.EMPLOYEES)
    .where('employeeNumber', '==', employeeNumber)
    .limit(2)
    .get()
  const conflict = snap.docs.find((doc) => doc.id !== excludeId)
  if (conflict) {
    throw new AppError(
      'already-exists',
      `Employee number ${employeeNumber} is already used by ${(conflict.data().fullName as string | undefined) ?? conflict.id}.`,
    )
  }
}

/**
 * Enforces the HR.md §21 uniqueness rules (email, phone) against live
 * (non-archived) employees only — a resigned employee's record is archived, and
 * a rehire gets a fresh record that legitimately reuses their email/phone.
 * `excludeId` skips the record being updated.
 */
export async function assertContactFieldsUnique(
  fields: { email?: string; phone?: string },
  excludeId?: string,
): Promise<void> {
  const checks: Array<{ field: 'email' | 'phone'; value: string }> = []
  if (fields.email) checks.push({ field: 'email', value: fields.email })
  if (fields.phone) checks.push({ field: 'phone', value: fields.phone })

  for (const { field, value } of checks) {
    // Filtered in memory (not limit(2)) so archived rows can't crowd out a live conflict.
    const snap = await db.collection(COLLECTIONS.EMPLOYEES).where(field, '==', value).get()
    const conflict = snap.docs.find((doc) => doc.id !== excludeId && doc.data().isArchived !== true)
    if (conflict) {
      throw new AppError('already-exists', `An employee with this ${field} already exists (${conflict.id}).`)
    }
  }
}

/** Mirrors src/constants/hr.ts EMPLOYEE_ACTIVITY_TYPE (known frontend/functions duplication — keep in sync). */
export type EmployeeActivityType =
  | 'hired'
  | 'updated'
  | 'archived'
  | 'reactivated'
  | 'promoted'
  | 'employeeNumberChanged'
  | 'departmentTransfer'
  | 'outletTransfer'
  | 'disciplinaryWarning'
  | 'appraisalCompleted'
  | 'contractRenewed'
  | 'contractTerminated'
  | 'trainingCompleted'

/** Appends one entry to the employee's profile timeline (HR.md §13). */
export async function recordEmployeeActivity(
  employee: { id: string; departmentId?: string; outletId?: string },
  activityType: EmployeeActivityType,
  description: string,
  user: AuthedUser,
): Promise<void> {
  await db.collection(COLLECTIONS.EMPLOYEE_ACTIVITIES).add({
    employeeId: employee.id,
    activityType,
    description,
    departmentId: employee.departmentId ?? null,
    outletId: employee.outletId ?? null,
    ...newDocumentBaseFields(user.uid, 'completed'),
  })
}
