import { onCall } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions/v2'
import { FieldValue } from 'firebase-admin/firestore'
import {
  db,
  COLLECTIONS,
  REGION,
  PERMISSIONS,
  requireActiveUser,
  requirePermission,
  recordAuditEvent,
  newDocumentBaseFields,
  updatedFields,
  todayIso,
  AppError,
  handleError,
  successResponse,
} from '../../lib'
import { sendNotificationInternal } from '../../shared/notifications'
import { notificationMessage, posterPathFrom, validateDate, validateFields } from './validate'

/**
 * 1% Better Every Day — docs/modules/one-percent-better.md. One post per day,
 * keyed by its date. No approval step: HR publishes directly, as with
 * Announcements, and every change is in the audit log.
 */

async function resolvePoster(posterFileId: unknown, date: string): Promise<{ posterFileId: string; posterPath: string }> {
  if (typeof posterFileId !== 'string' || !posterFileId || posterFileId.includes('/')) {
    throw new AppError('invalid-argument', 'A poster picture is required.')
  }
  const snap = await db.collection(COLLECTIONS.FILES).doc(posterFileId).get()
  return { posterFileId, posterPath: posterPathFrom(snap.data(), date) }
}

/** §5 — every active user, the publisher included, so they can see that it went out. */
async function notifyEveryone(date: string, message: string, senderUid: string): Promise<number> {
  const users = await db.collection(COLLECTIONS.USERS).where('status', '==', 'active').get()
  const results = await Promise.allSettled(
    users.docs.map((doc) =>
      sendNotificationInternal({
        type: 'dailyImprovement',
        title: '1% Better Every Day',
        message,
        module: 'documents',
        priority: 'medium',
        recipientUid: doc.id,
        senderUid,
        referenceModule: 'documents',
        referenceId: date,
        actionUrl: `/documents/one-percent-better?date=${date}`,
      }),
    ),
  )
  // The post is already live, so a missed notification is logged rather than failing the publish.
  const failed = results.filter((result) => result.status === 'rejected').length
  if (failed > 0) logger.error(`1% Better ${date}: ${failed} of ${results.length} notifications failed.`)
  return results.length - failed
}

export const publishDailyImprovement = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.DAILY_IMPROVEMENT_PUBLISH)

    const data = (request.data ?? {}) as Record<string, unknown>
    const date = validateDate(data.date, todayIso())
    const fields = validateFields(data)
    const poster = await resolvePoster(data.posterFileId, date)

    const ref = db.collection(COLLECTIONS.DAILY_IMPROVEMENTS).doc(date)
    await db.runTransaction(async (tx) => {
      const existing = await tx.get(ref)
      // A removed day can be published again; a live one is edited instead.
      if (existing.exists && existing.data()?.isArchived !== true) {
        throw new AppError('already-exists', 'This day already has a post. Edit that one instead.')
      }
      tx.set(ref, {
        date,
        ...fields,
        ...poster,
        publishedAt: FieldValue.serverTimestamp(),
        publishedBy: user.uid,
        ...newDocumentBaseFields(user.uid),
      })
    })

    const recipientCount = await notifyEveryone(date, notificationMessage(fields.topic), user.uid)

    await recordAuditEvent({
      eventType: 'DailyImprovementPublished',
      category: 'Documents',
      module: 'documents',
      resourceType: 'dailyImprovement',
      resourceId: date,
      action: 'publish',
      user,
      newValues: { ...fields, ...poster },
      metadata: { recipientCount },
    })
    return successResponse({ date, recipientCount }, 'Post published.')
  } catch (error) {
    return handleError(error)
  }
})

/** Corrects a live post without notifying anyone again. The date is the id, so it can't change here. */
export const updateDailyImprovement = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.DAILY_IMPROVEMENT_PUBLISH)

    const data = (request.data ?? {}) as Record<string, unknown>
    const date = validateDate(data.date, todayIso())
    const fields = validateFields(data)

    const ref = db.collection(COLLECTIONS.DAILY_IMPROVEMENTS).doc(date)
    const snap = await ref.get()
    if (!snap.exists || snap.data()?.isArchived === true) {
      throw new AppError('not-found', 'That post no longer exists.')
    }
    const previous = snap.data()!
    // Leaving the poster out keeps the one already there.
    const poster = data.posterFileId ? await resolvePoster(data.posterFileId, date) : {}
    await ref.update({ ...fields, ...poster, ...updatedFields(user.uid) })

    await recordAuditEvent({
      eventType: 'DailyImprovementUpdated',
      category: 'Documents',
      module: 'documents',
      resourceType: 'dailyImprovement',
      resourceId: date,
      action: 'update',
      user,
      previousValues: {
        category: previous.category,
        audience: previous.audience,
        topic: previous.topic,
        doThis: previous.doThis,
        avoid: previous.avoid,
        impact: previous.impact,
        posterPath: previous.posterPath,
      },
      newValues: { ...fields, ...poster },
    })
    return successResponse({ date }, 'Post updated.')
  } catch (error) {
    return handleError(error)
  }
})

/** Soft delete only — same convention as deleteSop. The day can then be published again. */
export const deleteDailyImprovement = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.DAILY_IMPROVEMENT_PUBLISH)

    const date = validateDate((request.data as { date?: unknown } | null)?.date, todayIso())
    const ref = db.collection(COLLECTIONS.DAILY_IMPROVEMENTS).doc(date)
    const snap = await ref.get()
    if (!snap.exists || snap.data()?.isArchived === true) {
      throw new AppError('not-found', 'That post no longer exists.')
    }
    await ref.update({ status: 'archived', isArchived: true, ...updatedFields(user.uid) })

    await recordAuditEvent({
      eventType: 'DailyImprovementDeleted',
      category: 'Documents',
      module: 'documents',
      resourceType: 'dailyImprovement',
      resourceId: date,
      action: 'delete',
      user,
      previousValues: { topic: snap.data()!.topic },
    })
    return successResponse({ date }, 'Post removed.')
  } catch (error) {
    return handleError(error)
  }
})
