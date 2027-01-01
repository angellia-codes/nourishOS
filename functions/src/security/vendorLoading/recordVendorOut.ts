import { onCall } from 'firebase-functions/v2/https'
import {
  db,
  COLLECTIONS,
  REGION,
  requireActiveUser,
  requirePermission,
  recordAuditEvent,
  updatedFields,
  AppError,
  handleError,
  successResponse,
  PERMISSIONS,
} from '../../lib'
import { notifyVendorLoading } from './notify'
import { storedStep, validateLoadingId, validateVendorOut } from './helpers'

/**
 * vendor-loading-assist.md §4: closes a record when the vendor leaves. Any
 * guard who can submit may do it, since the vendor can leave on the next shift.
 */
export const recordVendorOut = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT)

    const input = (request.data ?? {}) as Record<string, unknown>
    const loadingId = validateLoadingId(input.loadingId)
    const vendorOut = await storedStep(validateVendorOut(input.vendorOut), loadingId, user)

    const ref = db.collection(COLLECTIONS.VENDOR_LOADINGS).doc(loadingId)
    // Two guards can close the same record at once; only the first may win.
    const saved = await db.runTransaction(async (tx) => {
      const data = (await tx.get(ref)).data()
      if (!data || data.isArchived) throw new AppError('not-found', 'Vendor loading not found.')
      if (data.vendorOut) {
        // The same guard again is a retry whose first answer was lost.
        if (data.vendorOut.recordedBy === user.uid) return null
        throw new AppError('already-exists', 'Vendor out has already been recorded.')
      }
      tx.update(ref, { vendorOut, status: 'completed', ...updatedFields(user.uid) })
      return { outletId: data.outletId, vendor: data.vendor, otherVendor: data.otherVendor }
    })
    if (!saved) return successResponse({ loadingId }, 'Vendor out saved.')

    await recordAuditEvent({
      eventType: 'VendorOutRecorded',
      category: 'Security',
      module: 'security',
      resourceType: 'vendorLoading',
      resourceId: loadingId,
      action: 'update',
      user,
      previousValues: { status: 'vendorIn' },
      newValues: { status: 'completed' },
    })

    await notifyVendorLoading('Vendor out', { id: loadingId, ...saved }, user)

    return successResponse({ loadingId }, 'Vendor out saved.')
  } catch (error) {
    return handleError(error)
  }
})
