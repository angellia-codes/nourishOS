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
import { validateReportFields, type ReportFields, type SectionInput } from './helpers'

/**
 * The storage path of every photo in the report, from the file's own record.
 * Only the caller's own uploads for this report count, so a report can't be
 * made to show another record's file.
 */
async function photoPaths(fields: ReportFields, reportId: string, uid: string): Promise<Map<string, string>> {
  const sections = [...fields.areas, ...fields.vendorVisits, fields.fireExtinguisher, fields.employeeCheck]
  const fileIds = [...new Set(sections.flatMap((section) => section.photoFileIds))]
  const paths = new Map<string, string>()
  if (fileIds.length === 0) return paths
  const files = await db.getAll(...fileIds.map((fileId) => db.collection(COLLECTIONS.FILES).doc(fileId)))
  for (const file of files) {
    const data = file.data()
    if (
      !data ||
      data.createdBy !== uid ||
      data.module !== 'security' ||
      data.resourceType !== 'securityShiftReport' ||
      data.resourceId !== reportId
    ) {
      throw new AppError('invalid-argument', 'A photo was not found. Please take it again.')
    }
    paths.set(file.id, data.storagePath as string)
  }
  return paths
}

/**
 * security-shift-report.md §4: files one guard's report for a shift.
 *
 * The client picks the report id, because the photos are uploaded against it
 * first. That also makes a retry safe: a second call with the same id from the
 * same guard returns the report already filed instead of a duplicate.
 *
 * Gated on `security.create`, which both guard roles already hold for patrols,
 * so no live role document needs a new permission.
 */
export const submitSecurityShiftReport = onCall({ region: REGION }, async (request) => {
  try {
    const user = await requireActiveUser(request)
    requirePermission(user, PERMISSIONS.PATROLS_CREATE)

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

    const paths = await photoPaths(fields, reportId, user.uid)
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
      fireExtinguisher: stored(fields.fireExtinguisher),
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
