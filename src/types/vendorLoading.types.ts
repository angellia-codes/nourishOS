import type { Role } from '@/constants/roles'
import type { BaseDocument } from './firestore.types'
import type { SecurityReportSection, SecurityVendor } from './securityShiftReport.types'

export interface VendorLoadingStep extends SecurityReportSection {
  recordedAt: string
  recordedBy: string
  recordedByName: string | null
  recordedByRoleId: Role
}

/** vendor-loading-assist.md §3: one vendor's visit, from arriving to leaving. */
export interface VendorLoading extends BaseDocument {
  status: 'vendorIn' | 'completed'
  outletId: string
  vendor: SecurityVendor
  /** The typed name when `vendor` is 'other', otherwise empty. */
  otherVendor: string
  vendorIn: VendorLoadingStep
  /** Null while the vendor is still at the outlet. */
  vendorOut: VendorLoadingStep | null
}
