import { onCall } from 'firebase-functions/v2/https'
import { FieldValue, Timestamp, type DocumentData, type DocumentReference } from 'firebase-admin/firestore'
import {
  db,
  COLLECTIONS,
  REGION,
  requireActiveUser,
  requirePermission,
  recordAuditEvent,
  newDocumentBaseFields,
  updatedFields,
  todayIso,
  AppError,
  handleError,
  successResponse,
  PERMISSIONS,
  type AuthedUser,
} from '../../lib'
import { sendNotificationInternal } from '../notifications'
import { newTaskData, notifyTaskAssignees, type CreateTaskInternalInput } from '../tasks'
import { assertPublishable, parseMinutesContent, type MinutesContent } from './minutesValidate'

/**
 * Minutes of Meeting for Executive Meetings — docs/modules/minutes-of-meeting.md.
 *
 * meetingMinutes/{eventId}: one document per event, under the event's own id.
 * `readers` (participants plus the scheduler) is the audience. The rules add
 * only Super Admin, for published minutes; the calendar's other full-access
 * roles see the event but not its minutes. calendar.writeMinutes lets someone write only where they are
 * already a reader.
 */

interface MinutesInput extends Record<string, unknown> {
  eventId?: string
  /** The revision the editor loaded; 0 for a new document. */
  revision?: number
}

function readersOf(event: DocumentData): string[] {
  return [...new Set([...((event.participants as string[] | undefined) ?? []), event.createdBy as string])]
}

/** §3: the tick alone opens nothing; the writer must belong to the meeting. Super Admin included. */
function assertBelongsToMeeting(event: DocumentData, user: AuthedUser): void {
  if (!readersOf(event).includes(user.uid)) {
    throw new AppError('permission-denied', 'Only people in this meeting can write its minutes.')
  }
}

async function loadMeeting(eventId: string | undefined, user: AuthedUser) {
  if (!eventId) throw new AppError('invalid-argument', 'eventId is required.')
  const eventRef = db.collection(COLLECTIONS.CALENDAR_EVENTS).doc(eventId)
  const event = (await eventRef.get()).data()
  if (!event) throw new AppError('not-found', 'Event not found.')
  assertBelongsToMeeting(event, user)
  if (event.eventType !== 'executiveMeeting') {
    throw new AppError('failed-precondition', 'Only Executive Meetings have minutes.')
  }
  return { eventRef, event, minutesRef: db.collection(COLLECTIONS.MEETING_MINUTES).doc(eventId) }
}

/** Kept on the minutes because the staff directory drops people who have left. */
async function displayNames(uids: string[]): Promise<Record<string, string>> {
  const snaps = await db.getAll(...uids.map((uid) => db.collection(COLLECTIONS.USERS).doc(uid)))
  return Object.fromEntries(
    snaps.map((snap) => [snap.id, (snap.data()?.displayName as string | undefined) || (snap.data()?.email as string | undefined) || snap.id]),
  )
}

interface StoreOptions {
  eventRef: DocumentReference
  event: DocumentData
  minutesRef: DocumentReference
  content: MinutesContent
  revision: number
  user: AuthedUser
  publish: boolean
}

/** Saves the whole document and, when publishing, its tasks in the same transaction: both land or neither does. */
async function storeMinutes(options: StoreOptions): Promise<{ revision: number; tasks: [string, CreateTaskInternalInput][] }> {
  const { eventRef, event, minutesRef, content, user, publish } = options
  const readers = readersOf(event)
  const participants = (event.participants as string[] | undefined) ?? []
  const names = await displayNames(readers)

  const tasks: [string, CreateTaskInternalInput][] = publish
    ? content.actionItems.map((item) => [
        db.collection(COLLECTIONS.TASKS).doc().id,
        {
          title: item.title,
          description: `From the minutes of "${event.title as string}".`,
          taskType: 'followUp',
          sourceModule: 'calendar',
          referenceId: eventRef.id,
          assignedTo: item.assignedTo,
          assignedBy: user.uid,
          priority: item.priority,
          dueDate: item.dueDate,
          tags: ['meetingMinutes'],
          viewers: readers,
          assignableTo: participants,
          push: false,
        },
      ])
    : []

  const revision = await db.runTransaction(async (tx) => {
    const [eventSnap, current] = await Promise.all([tx.get(eventRef), tx.get(minutesRef)])
    if (eventSnap.data()?.eventStatus !== 'confirmed') {
      throw new AppError('failed-precondition', 'This meeting was cancelled.')
    }
    const existing = current.data()
    if (existing?.minutesStatus === 'published') {
      throw new AppError('failed-precondition', 'These minutes are already published. Add a correction instead.')
    }
    if (((existing?.revision as number | undefined) ?? 0) !== options.revision) {
      throw new AppError('failed-precondition', 'Someone else changed these minutes. Reload the page to see their version.')
    }

    const minutesStatus = publish ? 'published' : 'draft'
    const nextRevision = options.revision + 1
    const fields = {
      eventId: eventRef.id,
      eventTitle: event.title,
      eventStartAt: event.startAt,
      participants,
      readers,
      names,
      otherParticipants: event.otherParticipants ?? null,
      absentUids: content.absentUids,
      topics: content.topics,
      actionItems: content.actionItems.map((item, index) => ({ ...item, taskId: tasks[index]?.[0] ?? null })),
      revision: nextRevision,
      minutesStatus,
      status: minutesStatus,
      publishedAt: publish ? FieldValue.serverTimestamp() : null,
      publishedBy: publish ? user.uid : null,
      outletId: event.outletId ?? null,
    }
    if (existing) tx.update(minutesRef, { ...fields, ...updatedFields(user.uid) })
    else tx.set(minutesRef, { corrections: [], ...newDocumentBaseFields(user.uid), ...fields })

    // Tells the calendar which button to show without reading the minutes.
    if (event.minutesStatus !== minutesStatus) tx.update(eventRef, { minutesStatus })
    for (const [taskId, task] of tasks) tx.set(db.collection(COLLECTIONS.TASKS).doc(taskId), newTaskData(task))
    return nextRevision
  })

  return { revision, tasks }
}

async function notifyReaders(event: DocumentData, eventId: string, user: AuthedUser, title: string, message: string) {
  await Promise.all(
    readersOf(event)
      .filter((uid) => uid !== user.uid)
      .map((recipientUid) =>
        sendNotificationInternal({
          type: 'alert',
          title,
          message,
          module: 'calendar',
          priority: 'medium',
          recipientUid,
          senderUid: user.uid,
          referenceModule: 'calendar',
          referenceId: eventId,
          actionUrl: `/calendar/${eventId}/minutes`,
        }),
      ),
  )
}

/** Audit entries carry counts only: what was discussed stays with the people in the meeting. */
function auditCounts(content: MinutesContent) {
  return { topics: content.topics.length, actionItems: content.actionItems.length, absent: content.absentUids.length }
}

async function saveOrPublish(data: unknown, user: AuthedUser, publish: boolean) {
  const input = (data ?? {}) as MinutesInput
  const meeting = await loadMeeting(input.eventId, user)
  if ((meeting.event.startAt as Timestamp).toMillis() > Date.now()) {
    throw new AppError('failed-precondition', 'Minutes open when the meeting starts.')
  }
  const content = parseMinutesContent(input, (meeting.event.participants as string[] | undefined) ?? [])
  if (publish) assertPublishable(content, todayIso())

  const { revision, tasks } = await storeMinutes({ ...meeting, content, revision: input.revision ?? 0, user, publish })

  await recordAuditEvent({
    eventType: publish ? 'MeetingMinutesPublished' : 'MeetingMinutesSaved',
    category: 'Operations',
    module: 'calendar',
    resourceType: 'meetingMinutes',
    resourceId: meeting.eventRef.id,
    action: publish ? 'publish' : 'update',
    user,
    newValues: { revision, ...auditCounts(content) },
  })
  return { ...meeting, revision, tasks }
}

export const saveMeetingMinutes = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.CALENDAR_WRITE_MINUTES)
    const { revision } = await saveOrPublish(request.data, user, false)
    return successResponse({ revision }, 'Draft saved.')
  } catch (error) {
    handleError(error)
  }
})

/** No approval step: Angel's decision, 2027-01-02 (minutes-of-meeting.md §2). */
export const publishMeetingMinutes = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.CALENDAR_WRITE_MINUTES)
    const { event, eventRef, revision, tasks } = await saveOrPublish(request.data, user, true)

    await Promise.all([
      notifyReaders(
        event,
        eventRef.id,
        user,
        'Meeting Minutes Published',
        `The minutes of "${event.title as string}" are ready to read.`,
      ),
      ...tasks.map(([taskId, task]) => notifyTaskAssignees(taskId, task)),
    ])
    return successResponse({ revision, taskCount: tasks.length }, 'Minutes published.')
  } catch (error) {
    handleError(error)
  }
})

/** Published minutes are locked; a correction is a dated note under them. */
export const addMeetingMinutesCorrection = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.CALENDAR_WRITE_MINUTES)
    const { eventId, note } = (request.data ?? {}) as { eventId?: string; note?: string }
    const body = typeof note === 'string' ? note.trim() : ''
    if (!body || body.length > 2000) {
      throw new AppError('invalid-argument', 'Write a correction of up to 2000 characters.')
    }
    const { event, minutesRef } = await loadMeeting(eventId, user)

    await db.runTransaction(async (tx) => {
      const minutes = (await tx.get(minutesRef)).data()
      if (minutes?.minutesStatus !== 'published') {
        throw new AppError('failed-precondition', 'Only published minutes can be corrected.')
      }
      tx.update(minutesRef, {
        // serverTimestamp() is not allowed inside an array.
        corrections: FieldValue.arrayUnion({ note: body, by: user.uid, byName: user.displayName, at: Timestamp.now() }),
        ...updatedFields(user.uid),
      })
    })

    await recordAuditEvent({
      eventType: 'MeetingMinutesCorrected',
      category: 'Operations',
      module: 'calendar',
      resourceType: 'meetingMinutes',
      resourceId: minutesRef.id,
      action: 'update',
      user,
    })
    await notifyReaders(
      event,
      minutesRef.id,
      user,
      'Meeting Minutes Corrected',
      `${user.displayName} added a correction to the minutes of "${event.title as string}".`,
    )
    return successResponse(undefined, 'Correction added.')
  } catch (error) {
    handleError(error)
  }
})
