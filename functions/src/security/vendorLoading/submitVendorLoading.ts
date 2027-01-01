import { onCall } from 'firebase-functions/v2/https'
import {
  db,
  COLLECTIONS,
  REGION,
  requireActiveUser,
  requirePermission,
  recordAuditEvent,
  newDocumentBaseFields,
  AppError,
  handleError,
  successResponse,
  PERMISSIONS,
} from '../../lib'
import { notifyVendorLoading } from './notify'
import { storedStep, validateLoadingId, validateVendorLoading } from './helpers'

/**
 * vendor-loading-assist.md §4: records a vendor arriving, and leaving too when
 * the guard already has that photo. A retry with the same id from the same
 * guard returns the record already saved instead of a duplicate.
 */
export const submitVendorLoading = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT)

    const input = (request.data ?? {}) as Record<string, unknown>
    const loadingId = validateLoadingId(input.loadingId)
    const fields = validateVendorLoading(input)

    const ref = db.collection(COLLECTIONS.VENDOR_LOADINGS).doc(loadingId)
    const existing = await ref.get()
    if (existing.exists) {
      if (existing.data()!.createdBy !== user.uid) {
        throw new AppError('already-exists', 'This vendor loading has already been saved.')
      }
      return successResponse({ loadingId }, 'Vendor loading saved.')
    }

    const { outletId, vendor, otherVendor } = fields
    const status = fields.vendorOut ? 'completed' : 'vendorIn'
    // .create(), not .set(): two overlapping retries must not overwrite each other.
    await ref.create({
      outletId,
      vendor,
      otherVendor,
      vendorIn: await storedStep(fields.vendorIn, loadingId, user),
      vendorOut: fields.vendorOut ? await storedStep(fields.vendorOut, loadingId, user) : null,
      ...newDocumentBaseFields(user.uid, status),
    })

    await recordAuditEvent({
      eventType: 'VendorLoadingSubmitted',
      category: 'Security',
      module: 'security',
      resourceType: 'vendorLoading',
      resourceId: loadingId,
      action: 'create',
      user,
      newValues: { outletId, vendor, otherVendor, status },
    })

    await notifyVendorLoading(
      fields.vendorOut ? 'Vendor out' : 'Vendor in',
      { id: loadingId, outletId, vendor, otherVendor },
      user,
    )

    return successResponse({ loadingId }, 'Vendor loading saved.')
  } catch (error) {
    return handleError(error)
  }
})
