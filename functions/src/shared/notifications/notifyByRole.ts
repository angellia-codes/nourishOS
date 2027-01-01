import { db, COLLECTIONS } from '../../lib'
import { sendNotificationInternal } from './notifications'
import type { PushText } from './pushCopy'

interface NotifyUsersInput {
  module: string
  title: string
  message: string
  referenceId?: string
  priority?: 'critical' | 'high' | 'medium' | 'low' | 'informational'
  /** Pass-through to sendNotificationInternal — see its doc comment. */
  whatsapp?: boolean
  actionUrl?: string
  /** Pass-through to sendNotificationInternal — see its doc comment. */
  push?: PushText
}

export interface NotifyUsersByRoleInput extends NotifyUsersInput {
  role: string
  /** equipment-master-design.md §5.2 — narrows to one outlet's holders of `role`, instead of every outlet's. */
  outletId?: string
}

export interface NotifyUsersByPermissionInput extends NotifyUsersInput {
  permission: string
  /** Usually whoever caused the notification. */
  exceptUid?: string
}

export async function notifyUsersByRole(input: NotifyUsersByRoleInput): Promise<void> {
  let query = db
    .collection(COLLECTIONS.USERS)
    .where('roleId', '==', input.role)
    .where('status', '==', 'active')
  if (input.outletId) {
    query = query.where('outletId', '==', input.outletId)
  }
  const usersSnap = await query.get()
  await notifyEach(usersSnap.docs.map((userDoc) => userDoc.id), input)
}

/** Firestore's cap on the values of one `in` filter. */
const MAX_IN = 30

/**
 * Everyone whose role holds `permission`, read from the live role documents so
 * it follows the ticks in Settings > Roles & Permissions. superAdmin is always
 * included, as it bypasses every permission check.
 */
export async function notifyUsersByPermission(input: NotifyUsersByPermissionInput): Promise<void> {
  const rolesSnap = await db
    .collection(COLLECTIONS.ROLES)
    .where('permissions', 'array-contains', input.permission)
    .get()
  const roleIds = [...new Set(['superAdmin', ...rolesSnap.docs.map((roleDoc) => roleDoc.id)])]
  const chunks: string[][] = []
  for (let i = 0; i < roleIds.length; i += MAX_IN) chunks.push(roleIds.slice(i, i + MAX_IN))
  const snaps = await Promise.all(
    chunks.map((chunk) =>
      db.collection(COLLECTIONS.USERS).where('roleId', 'in', chunk).where('status', '==', 'active').get(),
    ),
  )
  const uids = snaps.flatMap((snap) => snap.docs.map((userDoc) => userDoc.id))
  await notifyEach(uids.filter((uid) => uid !== input.exceptUid), input)
}

async function notifyEach(uids: string[], input: NotifyUsersInput): Promise<void> {
  await Promise.all(
    uids.map((recipientUid) =>
      sendNotificationInternal({
        type: 'alert',
        title: input.title,
        message: input.message,
        module: input.module,
        priority: input.priority ?? 'medium',
        recipientUid,
        referenceModule: input.module,
        referenceId: input.referenceId,
        whatsapp: input.whatsapp,
        actionUrl: input.actionUrl,
        push: input.push,
      }),
    ),
  )
}
