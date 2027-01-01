import { createHash } from 'node:crypto'
import { onCall } from 'firebase-functions/v2/https'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { logger } from 'firebase-functions/v2'
import { getMessaging } from 'firebase-admin/messaging'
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
} from '../../lib'
import { confirmationPush, defaultPush, type PushText } from './pushCopy'

/**
 * Push channel of the Notification Engine (notifications.md §6 Phase 2), over
 * Firebase Cloud Messaging.
 *
 * Uses FCM registration tokens, which Google has deprecated in favour of
 * Firebase Installation IDs with no end date announced. Installation IDs need
 * firebase >= 12.14 and firebase-admin >= 14.1; the only code that knows about
 * tokens is this file and src/services/shared/pushService.ts.
 */

interface Device {
  token: string
  lang: 'en' | 'id'
}

/** One document per device, so a shared tablet belongs to whoever turned it on last. */
const deviceRef = (token: string) =>
  db.collection(COLLECTIONS.PUSH_DEVICES).doc(createHash('sha256').update(token).digest('hex'))

/** Best effort, like WhatsApp: the in-app notification is the durable record. */
async function sendToDevices(devices: Device[], text: PushText, url: string, tag: string): Promise<void> {
  if (devices.length === 0) return

  // Data-only: public/push-sw.js draws the notification. A `notification` block
  // would be drawn by Firebase's own worker, which this app doesn't load.
  const { responses } = await getMessaging().sendEach(
    devices.map(({ token, lang }) => ({
      token,
      data: { title: text.title[lang], body: text.body[lang], url, tag },
      webpush: { headers: { TTL: '86400', Urgency: 'high' } },
    })),
  )

  await Promise.all(
    responses.map(async ({ error }, index) => {
      if (!error) return
      if (error.code === 'messaging/registration-token-not-registered') {
        await deviceRef(devices[index].token).delete()
        return
      }
      logger.error(`Push failed: ${error.code} ${error.message}`)
    }),
  )
}

/**
 * Sends every in-app notification to the recipient's phones, with the caller's
 * `push` text or `defaultPush`'s. A trigger, so nobody's Save
 * waits for Google. Firestore can deliver an event twice; the tag makes the
 * second one replace the first on screen.
 */
export const sendPushOnNotificationCreated = onDocumentCreated(
  { document: 'notifications/{notificationId}', region: REGION },
  async (event) => {
    const notification = event.data?.data()
    if (!notification) return

    const uid = notification.recipientUid as string
    const [userSnap, devicesSnap] = await Promise.all([
      db.collection(COLLECTIONS.USERS).doc(uid).get(),
      db.collection(COLLECTIONS.PUSH_DEVICES).where('uid', '==', uid).limit(100).get(),
    ])
    // A suspended or departed employee's phone may still be linked.
    if (userSnap.data()?.status !== 'active') return

    await sendToDevices(
      devicesSnap.docs.map((doc) => doc.data() as Device),
      (notification.push as PushText | undefined) ??
        defaultPush(notification as Parameters<typeof defaultPush>[0]),
      (notification.actionUrl as string | null) ?? '/',
      event.params.notificationId,
    )
  },
)

function requireToken(token: unknown): string {
  if (typeof token !== 'string' || !token || token.length > 4096) {
    throw new AppError('invalid-argument', 'token is required.')
  }
  return token
}

/** Links this device to the caller, taking it over from whoever had it before. */
export const registerPushDevice = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    const input = (request.data ?? {}) as { token?: unknown; lang?: unknown; confirm?: unknown }
    const token = requireToken(input.token)
    const lang = input.lang === 'id' ? 'id' : 'en'

    const ref = deviceRef(token)
    const previousUid = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (snap.exists) tx.update(ref, { uid: user.uid, lang, ...updatedFields(user.uid) })
      else tx.set(ref, { uid: user.uid, token, lang, ...newDocumentBaseFields(user.uid) })
      return (snap.data()?.uid as string | undefined) ?? null
    })

    // The app re-registers weekly and on a language change; only a new link is worth a log entry.
    if (previousUid !== user.uid) {
      await recordAuditEvent({
        eventType: 'PushDeviceLinked',
        category: 'Notifications',
        module: 'notifications',
        resourceType: 'pushDevice',
        resourceId: ref.id,
        action: 'create',
        user,
        previousValues: { uid: previousUid },
        newValues: { uid: user.uid },
      })
    }

    if (input.confirm === true) {
      await sendToDevices([{ token, lang }], confirmationPush(), '/', 'push-on').catch((error) =>
        logger.error('Push confirmation failed', error),
      )
    }

    return successResponse(undefined, 'Notifications are on for this device.')
  } catch (error) {
    handleError(error)
  }
})

export const unregisterPushDevice = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    const ref = deviceRef(requireToken((request.data as { token?: unknown } | null)?.token))

    const removed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      // Already gone, or someone else has turned it on since: nothing of the caller's to remove.
      if (snap.data()?.uid !== user.uid) return false
      tx.delete(ref)
      return true
    })

    if (removed) {
      await recordAuditEvent({
        eventType: 'PushDeviceUnlinked',
        category: 'Notifications',
        module: 'notifications',
        resourceType: 'pushDevice',
        resourceId: ref.id,
        action: 'delete',
        user,
        previousValues: { uid: user.uid },
      })
    }

    return successResponse(undefined, 'Notifications are off for this device.')
  } catch (error) {
    handleError(error)
  }
})
