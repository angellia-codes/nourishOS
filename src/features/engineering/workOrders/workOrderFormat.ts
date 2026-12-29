import { Inbox, UserCheck, Wrench, CheckCheck, Lock, type LucideIcon } from 'lucide-react'
import type { StatusTone } from '@/components/ui'
import type { Priority } from '@/constants/statuses'
import { txMap } from '@/lib/i18n'
import type { WorkOrderStatus, WorkOrderType } from '@/types'

/**
 * Photos are plain `files` documents; the resourceType separates the
 * condition-on-arrival shot from the proof-of-completion one. Mirrors
 * functions/src/operations/workOrders/helpers.ts, which gates completion on
 * an after photo existing.
 */
export const WORK_ORDER_PHOTO_BEFORE = 'workOrder'
export const WORK_ORDER_PHOTO_AFTER = 'workOrderAfter'

/** FEATURE_SPECIFICATIONS.md Module 5 — Request → Assign → In Progress → Completed → Closed. */
export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = txMap({
  open: 'Open',
  assigned: 'Assigned',
  inProgress: 'In Progress',
  completed: 'Completed',
  closed: 'Closed',
})

export const WORK_ORDER_STATUS_TONE: Record<WorkOrderStatus, StatusTone> = {
  open: 'info',
  assigned: 'warning',
  inProgress: 'warning',
  completed: 'success',
  closed: 'closed',
}

export const WORK_ORDER_STATUS_ICON: Record<WorkOrderStatus, LucideIcon> = {
  open: Inbox,
  assigned: UserCheck,
  inProgress: Wrench,
  completed: CheckCheck,
  closed: Lock,
}

/** Mirrors functions/src/operations/workOrders/helpers.ts. */
export const WORK_ORDER_TYPE_LABELS: Record<WorkOrderType, string> = txMap({
  civil: 'Civil',
  electrical: 'Electrical',
  kitchenEquipment: 'Kitchen Equipment',
  ac: 'AC',
  plumbing: 'Plumbing',
})

export const WORK_ORDER_PRIORITY_LABELS: Record<Priority, string> = txMap({
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
})

export const WORK_ORDER_PRIORITY_VARIANT: Record<Priority, 'neutral' | 'success' | 'warning' | 'error' | 'info'> = {
  critical: 'error',
  high: 'error',
  medium: 'warning',
  low: 'neutral',
}
