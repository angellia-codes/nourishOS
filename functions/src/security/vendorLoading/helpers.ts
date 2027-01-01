import { FieldValue } from 'firebase-admin/firestore'
import { AppError, type AuthedUser } from '../../lib'
import { storedPhotoPaths } from '../photos'
import { REPORT_OUTLETS, oneOf, section, vendorFields, type SectionInput } from '../shiftReports/helpers'

/** vendor-loading-assist.md §3. Outlets, vendors and the photo cap are the ones shift reports use. */
export interface VendorLoadingFields {
  outletId: string
  vendor: string
  otherVendor: string
  vendorIn: SectionInput
  /** Null while the vendor is still at the outlet. */
  vendorOut: SectionInput | null
}

/** The client picks the id, because the photos are uploaded against it first. */
export function validateLoadingId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9-]{20,40}$/.test(value)) {
    throw new AppError('invalid-argument', 'A valid loadingId is required.')
  }
  return value
}

export function validateVendorOut(value: unknown): SectionInput {
  const vendorOut = section(value)
  if (vendorOut.photoFileIds.length === 0) {
    throw new AppError('invalid-argument', 'Take a photo for vendor out.')
  }
  return vendorOut
}

/** Shape and completeness only. The photo ids are checked against the `files` collection by the callable. */
export function validateVendorLoading(input: Record<string, unknown>): VendorLoadingFields {
  const outletId = oneOf(input.outletId, REPORT_OUTLETS, 'outlet')
  const vendor = vendorFields(input)
  const vendorIn = section(input.vendorIn)
  if (vendorIn.photoFileIds.length === 0) {
    throw new AppError('invalid-argument', 'Take a photo for vendor in.')
  }
  return { outletId, ...vendor, vendorIn, vendorOut: input.vendorOut ? validateVendorOut(input.vendorOut) : null }
}

/** One step as stored: its photos and notes, and who recorded it when. */
export async function storedStep(step: SectionInput, loadingId: string, user: AuthedUser) {
  const paths = await storedPhotoPaths(step.photoFileIds, 'vendorLoading', loadingId, user.uid)
  return {
    notes: step.notes,
    photos: step.photoFileIds.map((fileId) => ({ fileId, storagePath: paths.get(fileId)! })),
    recordedAt: FieldValue.serverTimestamp(),
    recordedBy: user.uid,
    // Denormalized so the pages can name the guard without a second read.
    recordedByName: user.displayName || null,
    recordedByRoleId: user.roleId,
  }
}
