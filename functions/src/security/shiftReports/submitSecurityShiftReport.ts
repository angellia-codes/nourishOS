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
import { OUTLET_NAMES } from '../../lib/organization'
import { notifyUsersByRole } from '../../shared/notifications'
import { storedPhotoPaths } from '../photos'
import { validateReportFields, type SectionInput } from './helpers'

/**
 * security-shift-report.md §4: files one guard's report for a shift.
 *
 * The client picks the report id, because the photos are uploaded against it
 * first. That also makes a retry safe: a second call with the same id from the
 * same guard returns the report already filed instead of a duplicate.
 */
export const submitSecurityShiftReport = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT)

    const input = (request.data ?? {}) as Record<string, unknown>
    const reportId = input.reportId
    if (typeof reportId !== 'string' || !/^[A-Za-z0-9-]{20,40}$/.test(reportId)) {
      throw new AppError('invalid-argument', 'A valid reportId is required.')
    }
    const fields = validateReportFields(input)

    const ref = db.collection(COLLECTIONS.SECURITY_SHIFT_REPORTS).doc(reportId)
    const existing = await ref.get()
    if (existing.exists) {
      if (existing.data()!.createdBy !== user.uid) {
        throw new AppError('already-exists', 'This report has already been submitted.')
      }
      return successResponse({ reportId }, 'Shift report submitted.')
    }

    const sections = [...fields.areas, ...fields.vendorVisits, ...fields.fireExtinguishers, fields.employeeCheck]
    const paths = await storedPhotoPaths(
      sections.flatMap((section) => section.photoFileIds),
      'securityShiftReport',
      reportId,
      user.uid,
    )
    const stored = ({ notes, photoFileIds }: SectionInput) => ({
      notes,
      photos: photoFileIds.map((fileId) => ({ fileId, storagePath: paths.get(fileId)! })),
    })

    // .create(), not .set(): two overlapping retries must not overwrite each other.
    await ref.create({
      outletId: fields.outletId,
      shift: fields.shift,
      areas: fields.areas.map((row) => ({ area: row.area, ...stored(row) })),
      vendorVisits: fields.vendorVisits.map((row) => ({
        vendor: row.vendor,
        otherVendor: row.otherVendor,
        ...stored(row),
      })),
      fireExtinguishers: fields.fireExtinguishers.map((row) => ({
        extinguisherType: row.extinguisherType,
        ...stored(row),
      })),
      employeeCheck: stored(fields.employeeCheck),
      // Denormalized so the list can name the guard without a second read.
      submittedByName: user.displayName || null,
      submittedByRoleId: user.roleId,
      ...newDocumentBaseFields(user.uid, 'submitted'),
    })

    await recordAuditEvent({
      eventType: 'SecurityShiftReportSubmitted',
      category: 'Security',
      module: 'security',
      resourceType: 'securityShiftReport',
      resourceId: reportId,
      action: 'create',
      user,
      newValues: { outletId: fields.outletId, shift: fields.shift },
    })

    await notifyUsersByRole({
      role: 'generalManager',
      module: 'security',
      title: 'Security shift report filed',
      message: `${OUTLET_NAMES[fields.outletId]} · ${fields.shift} shift · ${user.displayName || 'A guard'}`,
      referenceId: reportId,
      priority: 'informational',
    })

    return successResponse({ reportId }, 'Shift report submitted.')
  } catch (error) {
    return handleError(error)
  }
})
