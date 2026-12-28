import { callFunction } from '@/services/api'
import { getDocument, subscribeToCollection, orderBy, type Unsubscribe } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type { Priority } from '@/constants/statuses'
import type { WorkOrder, WorkOrderStatus, WorkOrderType } from '@/types'

export interface CreateWorkOrderInput {
  /** The type's label. The server derives it from `type`; still sent because a server older than `type` requires it. */
  title: string
  type: WorkOrderType
  description: string
  location: string
  priority: Priority
  outletId: string
  departmentId: string
}

export function createWorkOrder(input: CreateWorkOrderInput): Promise<{ workOrderId: string }> {
  return callFunction('createWorkOrder', input)
}

export function updateWorkOrderStatus(input: {
  workOrderId: string
  status: WorkOrderStatus
  /** Left off an `assigned` move, the caller is accepting the job themselves. */
  assignedTo?: string
  notes?: string
  resolutionNotes?: string
}): Promise<{ workOrderId: string }> {
  return callFunction('updateWorkOrderStatus', input)
}

export function getWorkOrder(workOrderId: string): Promise<WorkOrder | null> {
  return getDocument<WorkOrder>(COLLECTIONS.WORK_ORDERS, workOrderId)
}

export function subscribeToWorkOrders(
  onChange: (rows: WorkOrder[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<WorkOrder>(COLLECTIONS.WORK_ORDERS, [orderBy('createdAt', 'desc')], onChange, onError)
}
