import type { ApprovalStatus } from '@/constants/statuses'
import type { StatusTone } from '@/components/ui'
import { Clock, Check, X, RotateCcw, Ban, FileEdit, Send, CheckCheck, AlarmClock, type LucideIcon } from 'lucide-react'
import { tx, txMap } from '@/lib/i18n'

/**
 * What an approvable resource is called, and where its record lives.
 *
 * Keyed exactly like `APPROVAL_ROUTES` in functions/src/shared/approval/routes.ts
 * (`${module}/${resourceType}`). Adding a route there without adding it here
 * yields an unlinked row rather than a crash — the queue is driven by whatever
 * the engine actually routes, not by a hardcoded list of resource types.
 *
 * dashboard.md §9 also names Expense Requests, SOP Approvals, Documents and
 * Work Orders; none of those has a route in the engine yet, so none can appear.
 */
export const APPROVAL_RESOURCES: Record<string, { label: string; routeFor?: (resourceId: string) => string }> = {
  'hr/appraisal': { get label() { return tx('Appraisal') }, routeFor: (id) => `/hr/appraisals/${id}` },
  'hr/appraisalV2': { get label() { return tx('Appraisal') }, routeFor: (id) => `/hr/appraisals/${id}` },
  'hr/appraisalTemplate': { get label() { return tx('Appraisal Template') }, routeFor: (id) => `/hr/appraisal-templates/${id}` },
  // Renamed from 'hr/requisition' when Recruitment split out of HR (2026-08-19);
  // approvalRequests raised before then still carry the old key.
  'recruitment/requisition': { get label() { return tx('Requisition') }, routeFor: (id) => `/recruitment/requisitions/${id}` },
  'hr/requisition': { get label() { return tx('Requisition') }, routeFor: (id) => `/recruitment/requisitions/${id}` },
  // No renewal-approval UI ships yet, so this one renders as a row without a link.
  'hr/contract': { get label() { return tx('Contract') } },
  // resourceId is the contract doc id (functions/src/hr/contracts/index.ts's
  // resolved handler resolves it the same way) — HR_OPERATIONS.md §9.14.
  'hr/contractSigning': { get label() { return tx('Contract Signing') }, routeFor: (id) => `/hr/contracts/${id}/signing` },
  'people/attendancePeriod': {
    get label() { return tx('Attendance Period') },
    routeFor: (id) => `/hr/attendance/periods/${id}`,
  },
  // welcome-portal.md §3.3 step 7 — the resourceId is the employee, so the
  // row links straight to the profile HR is checking the submission against.
  'hr/onboardingVerification': {
    get label() { return tx('Onboarding Verification') },
    routeFor: (id) => `/hr/employees/${id}`,
  },
  'hr/payrollBatch': { get label() { return tx('Payroll Batch') }, routeFor: (id) => `/hr/payroll/batches/${id}` },
  'hr/position': { get label() { return tx('Position') }, routeFor: (id) => `/positions/${id}` },
  'hr/employeeCommunication': {
    get label() { return tx('Employee Communication') },
    routeFor: (id) => `/communications/employee/${id}`,
  },
  // The calendar has an agenda but no per-event page, so this one is unlinked.
  'calendar/companyEvent': { get label() { return tx('Company Event') } },
  'operations/project': { get label() { return tx('Project') }, routeFor: (id) => `/operations/projects/${id}` },
  'operations/equipmentDecommission': {
    get label() { return tx('Equipment Decommission') },
    routeFor: (id) => `/engineering/assets/${id}`,
  },
  'finance/expenseRequest': { get label() { return tx('Expense Request') }, routeFor: (id) => `/finance/expenses/${id}` },
}

export function approvalResourceKey(module: string, resourceType: string): string {
  return `${module}/${resourceType}`
}

/** Falls back to the raw resourceType so an unmapped route is still legible. */
export function approvalResourceLabel(module: string, resourceType: string): string {
  return APPROVAL_RESOURCES[approvalResourceKey(module, resourceType)]?.label ?? resourceType
}

export function approvalResourceRoute(module: string, resourceType: string, resourceId: string): string | null {
  return APPROVAL_RESOURCES[approvalResourceKey(module, resourceType)]?.routeFor?.(resourceId) ?? null
}

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = txMap({
  draft: 'Draft',
  submitted: 'Submitted',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  returnedForRevision: 'Returned',
  cancelled: 'Cancelled',
  completed: 'Completed',
  expired: 'Expired',
})

/** STYLE_GUIDE.md § Shared components — the workflow ramp, same mapping shape every module uses. */
export const APPROVAL_STATUS_TONE: Record<ApprovalStatus, StatusTone> = {
  draft: 'draft',
  submitted: 'info',
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  returnedForRevision: 'warning',
  cancelled: 'neutral',
  completed: 'closed',
  expired: 'error',
}

export const APPROVAL_STATUS_ICON: Record<ApprovalStatus, LucideIcon> = {
  draft: FileEdit,
  submitted: Send,
  pending: Clock,
  approved: Check,
  rejected: X,
  returnedForRevision: RotateCcw,
  cancelled: Ban,
  completed: CheckCheck,
  expired: AlarmClock,
}

/** Still in flight — approval_engine.md §5. Anything else has resolved and leaves the widget. */
const OPEN_APPROVAL_STATUSES: ApprovalStatus[] = ['draft', 'submitted', 'pending', 'returnedForRevision']

export function isOpenApproval(approvalStatus: ApprovalStatus): boolean {
  return OPEN_APPROVAL_STATUSES.includes(approvalStatus)
}
