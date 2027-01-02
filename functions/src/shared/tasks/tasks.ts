import { onCall } from 'firebase-functions/v2/https'
import { FieldValue, Timestamp } from 'firebase-admin/firestore'
import {
  db,
  COLLECTIONS,
  REGION,
  requireActiveUser,
  recordAuditEvent,
  newDocumentBaseFields,
  updatedFields,
  AppError,
  handleError,
  successResponse,
  type AuthedUser,
} from '../../lib'
import { sendNotificationInternal, taskPush } from '../notifications'
import { recordActivityInternal } from '../activity'

/** Mirrors TASK_TYPE / PRIORITY in src/constants/statuses.ts (TASK_ENGINE.md §4, §7) — known duplication, keep in sync. */
const TASK_TYPES = [
  'approval',
  'checklist',
  'reminder',
  'followUp',
  'training',
  'inspection',
  'maintenance',
  'documentReview',
  'recruitment',
  'performanceReview',
  'assetAssignment',
  'custom',
] as const
const PRIORITIES = ['critical', 'high', 'medium', 'low'] as const

/** Statuses a task can no longer be acted on from — TASK_ENGINE.md §6 terminal states. */
export const TERMINAL_TASK_STATUSES = ['completed', 'verified', 'closed', 'cancelled', 'archived']

export interface CreateTaskInternalInput {
  title: string
  description?: string
  taskType: (typeof TASK_TYPES)[number]
  sourceModule: string
  referenceId?: string
  /** Normalized to an array in Firestore — required for array-contains queries (src/types/task.types.ts). */
  assignedTo: string | string[]
  assignedBy: string
  priority: (typeof PRIORITIES)[number]
  dueDate?: string // ISO YYYY-MM-DD or full ISO datetime — converted to Timestamp here
  /** Free-form labels for cross-module filtering (e.g. ['dailyUpdate'], ['incident']) — TASK_ENGINE.md §5. */
  tags?: string[]
  /** false when the title can name people: the lock screen then only says there is a task. */
  push?: boolean
  /**
   * Set when the task belongs to a closed group (minutes-of-meeting.md §5):
   * these people can follow it, and it stays out of the company activity feed.
   */
  viewers?: string[]
  /** The only people it can be reassigned to. Omitted: anyone. */
  assignableTo?: string[]
}

function assigneesOf(input: CreateTaskInternalInput): string[] {
  return (Array.isArray(input.assignedTo) ? input.assignedTo : [input.assignedTo]).filter(Boolean)
}

/** The task document, for a caller that writes it inside its own transaction and then calls notifyTaskAssignees. */
export function newTaskData(input: CreateTaskInternalInput) {
  const assignedTo = assigneesOf(input)
  if (assignedTo.length === 0) {
    throw new AppError('invalid-argument', 'assignedTo must contain at least one user.')
  }

  let dueDate: Timestamp | null = null
  if (input.dueDate) {
    const parsed = Date.parse(input.dueDate)
    if (Number.isNaN(parsed)) {
      throw new AppError('invalid-argument', 'dueDate must be a valid ISO date string.')
    }
    dueDate = Timestamp.fromMillis(parsed)
  }

  return {
    title: input.title,
    description: input.description ?? null,
    taskType: input.taskType,
    sourceModule: input.sourceModule,
    referenceId: input.referenceId ?? null,
    assignedTo,
    assignedBy: input.assignedBy,
    priority: input.priority,
    taskStatus: 'assigned',
    dueDate,
    tags: input.tags ?? [],
    ...(input.viewers ? { viewers: input.viewers } : {}),
    ...(input.assignableTo ? { assignableTo: input.assignableTo } : {}),
    ...newDocumentBaseFields(input.assignedBy),
  }
}

export async function notifyTaskAssignees(taskId: string, input: CreateTaskInternalInput): Promise<void> {
  await Promise.all(
    assigneesOf(input).map((recipientUid) =>
      sendNotificationInternal({
        type: 'task',
        title: 'New Task Assigned',
        message: input.title,
        module: input.sourceModule,
        priority: input.priority,
        recipientUid,
        senderUid: input.assignedBy,
        referenceModule: input.sourceModule,
        referenceId: taskId,
        actionUrl: `/communications/tasks/${taskId}`,
        push: input.push === false ? undefined : taskPush(input.title, input.sourceModule),
      }),
    ),
  )
}

/**
 * Internal — other Cloud Functions (approval SLAs, contract alerts, …)
 * create tasks through this, same as sendNotificationInternal. The caller
 * owns auth/validation of its own request; newTaskData validates the task shape.
 */
export async function createTaskInternal(input: CreateTaskInternalInput): Promise<string> {
  const taskRef = db.collection(COLLECTIONS.TASKS).doc()
  await taskRef.set(newTaskData(input))
  await notifyTaskAssignees(taskRef.id, input)
  return taskRef.id
}

export const createTask = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    const input = (request.data ?? {}) as Partial<CreateTaskInternalInput>

    if (!input.title?.trim() || !input.sourceModule?.trim()) {
      throw new AppError('invalid-argument', 'title and sourceModule are required.')
    }
    if (!TASK_TYPES.includes(input.taskType as (typeof TASK_TYPES)[number])) {
      throw new AppError('invalid-argument', `taskType must be one of: ${TASK_TYPES.join(', ')}.`)
    }
    if (!PRIORITIES.includes(input.priority as (typeof PRIORITIES)[number])) {
      throw new AppError('invalid-argument', `priority must be one of: ${PRIORITIES.join(', ')}.`)
    }
    if (!input.assignedTo || (Array.isArray(input.assignedTo) && input.assignedTo.length === 0)) {
      throw new AppError('invalid-argument', 'assignedTo is required.')
    }

    const taskId = await createTaskInternal({
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      taskType: input.taskType as (typeof TASK_TYPES)[number],
      sourceModule: input.sourceModule.trim(),
      referenceId: input.referenceId,
      assignedTo: input.assignedTo,
      assignedBy: user.uid,
      priority: input.priority as (typeof PRIORITIES)[number],
      dueDate: input.dueDate,
    })

    await recordAuditEvent({
      eventType: 'TaskCreated',
      category: 'Tasks',
      module: input.sourceModule.trim(),
      resourceType: 'task',
      resourceId: taskId,
      action: 'create',
      user,
      newValues: { title: input.title.trim(), taskType: input.taskType, priority: input.priority },
    })

    return successResponse({ taskId }, 'Task created.')
  } catch (error) {
    handleError(error)
  }
})

export const assignTask = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    const { taskId, assignedTo } = (request.data ?? {}) as {
      taskId?: string
      assignedTo?: string | string[]
    }

    if (!taskId || !assignedTo || (Array.isArray(assignedTo) && assignedTo.length === 0)) {
      throw new AppError('invalid-argument', 'taskId and assignedTo are required.')
    }
    const newAssignees = (Array.isArray(assignedTo) ? assignedTo : [assignedTo]).filter(Boolean)

    const taskRef = db.collection(COLLECTIONS.TASKS).doc(taskId)
    const taskSnap = await taskRef.get()
    if (!taskSnap.exists) {
      throw new AppError('not-found', 'Task not found.')
    }
    const task = taskSnap.data()!

    if (TERMINAL_TASK_STATUSES.includes(task.taskStatus)) {
      throw new AppError('failed-precondition', `This task is already ${task.taskStatus}.`)
    }
    const isCreator = task.assignedBy === user.uid
    const isAssignee = (task.assignedTo as string[]).includes(user.uid)
    if (!isCreator && !isAssignee) {
      throw new AppError('permission-denied', 'Only the task creator or a current assignee can reassign it.')
    }
    const assignableTo = task.assignableTo as string[] | undefined
    if (assignableTo && newAssignees.some((uid) => !assignableTo.includes(uid))) {
      throw new AppError('invalid-argument', 'This task can only go to people who were in the meeting.')
    }

    await taskRef.update({
      assignedTo: newAssignees,
      taskStatus: 'assigned',
      ...updatedFields(user.uid),
    })

    await Promise.all(
      newAssignees.map((recipientUid) =>
        sendNotificationInternal({
          type: 'task',
          title: 'Task Assigned to You',
          message: task.title,
          module: task.sourceModule,
          priority: task.priority,
          recipientUid,
          senderUid: user.uid,
          referenceModule: task.sourceModule,
          referenceId: taskId,
          actionUrl: `/communications/tasks/${taskId}`,
          // A closed group's task title stays off the lock screen.
          push: task.viewers ? undefined : taskPush(task.title, task.sourceModule),
        }),
      ),
    )

    await recordAuditEvent({
      eventType: 'TaskAssigned',
      category: 'Tasks',
      module: task.sourceModule,
      resourceType: 'task',
      resourceId: taskId,
      action: 'assign',
      user,
      previousValues: { assignedTo: task.assignedTo },
      newValues: { assignedTo: newAssignees },
    })

    return successResponse(undefined, 'Task reassigned.')
  } catch (error) {
    handleError(error)
  }
})

export interface CompleteTaskInternalInput {
  taskId: string
  actorUser: AuthedUser
  comment?: string
}

/**
 * Internal — the mutation half of completeTask, minus the "must be an
 * assignee" check (that's caller-facing policy, not an invariant). Other
 * Cloud Functions that complete a task as a side effect of their own,
 * already-authorized action (e.g. submitExitInterview closing the "Exit
 * Interview" offboarding task) call this directly with the real caller they
 * already resolved via requireActiveUser, instead of round-tripping through
 * the client-facing callable.
 */
export async function completeTaskInternal(input: CompleteTaskInternalInput): Promise<void> {
  const taskRef = db.collection(COLLECTIONS.TASKS).doc(input.taskId)
  const taskSnap = await taskRef.get()
  if (!taskSnap.exists) {
    throw new AppError('not-found', 'Task not found.')
  }
  const task = taskSnap.data()!

  if (TERMINAL_TASK_STATUSES.includes(task.taskStatus)) {
    throw new AppError('failed-precondition', `This task is already ${task.taskStatus}.`)
  }

  const actorUid = input.actorUser.uid

  await taskRef.update({
    taskStatus: 'completed',
    completedBy: actorUid,
    completedAt: FieldValue.serverTimestamp(),
    completionComment: input.comment?.trim() || null,
    ...updatedFields(actorUid),
  })

  await recordAuditEvent({
    eventType: 'TaskCompleted',
    category: 'Tasks',
    module: task.sourceModule,
    resourceType: 'task',
    resourceId: input.taskId,
    action: 'complete',
    user: input.actorUser,
    metadata: { comment: input.comment?.trim() || null },
  })

  // Everyone signed in can read the feed, so a closed group's task stays out of it.
  if (task.viewers) return

  await recordActivityInternal({
    eventType: 'TaskCompleted',
    module: task.sourceModule,
    title: `Task completed: ${task.title as string}`,
    resourceType: 'task',
    resourceId: input.taskId,
    actorUid,
    actionUrl: `/communications/tasks/${input.taskId}`,
  })
}

export const completeTask = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    const { taskId, comment } = (request.data ?? {}) as { taskId?: string; comment?: string }

    if (!taskId) {
      throw new AppError('invalid-argument', 'taskId is required.')
    }

    const taskSnap = await db.collection(COLLECTIONS.TASKS).doc(taskId).get()
    if (!taskSnap.exists) {
      throw new AppError('not-found', 'Task not found.')
    }
    const task = taskSnap.data()!
    if (!(task.assignedTo as string[]).includes(user.uid)) {
      throw new AppError('permission-denied', 'Only an assignee can complete this task.')
    }

    await completeTaskInternal({ taskId, actorUser: user, comment })

    return successResponse(undefined, 'Task completed.')
  } catch (error) {
    handleError(error)
  }
})

export const cancelTask = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    const { taskId, reason } = (request.data ?? {}) as { taskId?: string; reason?: string }

    if (!taskId) {
      throw new AppError('invalid-argument', 'taskId is required.')
    }

    const taskRef = db.collection(COLLECTIONS.TASKS).doc(taskId)
    const taskSnap = await taskRef.get()
    if (!taskSnap.exists) {
      throw new AppError('not-found', 'Task not found.')
    }
    const task = taskSnap.data()!

    if (TERMINAL_TASK_STATUSES.includes(task.taskStatus)) {
      throw new AppError('failed-precondition', `This task is already ${task.taskStatus}.`)
    }
    if (task.assignedBy !== user.uid) {
      throw new AppError('permission-denied', 'Only the task creator can cancel it.')
    }

    await taskRef.update({
      taskStatus: 'cancelled',
      cancellationReason: reason?.trim() || null,
      ...updatedFields(user.uid),
    })

    await recordAuditEvent({
      eventType: 'TaskCancelled',
      category: 'Tasks',
      module: task.sourceModule,
      resourceType: 'task',
      resourceId: taskId,
      action: 'cancel',
      user,
      metadata: { reason: reason?.trim() || null },
    })

    return successResponse(undefined, 'Task cancelled.')
  } catch (error) {
    handleError(error)
  }
})
