import type { Role } from '@/constants/roles'
import type { ExtinguisherType } from './fireExtinguisher.types'
import type { BaseDocument } from './firestore.types'

export type SecurityShift = 'morning' | 'middle' | 'afternoon' | 'night'
export type SecurityArea = 'restaurant' | 'parking' | 'waterTank'
export type SecurityVendor = 'water' | 'gas' | 'waste' | 'pestControl' | 'other'

export interface SecurityReportSection {
  notes: string
  photos: { fileId: string; storagePath: string }[]
}

/**
 * security-shift-report.md §3: one guard's report for one shift. Separate from
 * Operations' ShiftReport, which is the outlet's opening/closing report.
 */
export interface SecurityShiftReport extends BaseDocument {
  outletId: string
  shift: SecurityShift
  areas: (SecurityReportSection & { area: SecurityArea })[]
  /** Only on reports filed before Vendor Loading Assist became its own page (vendor-loading-assist.md). */
  vendorVisits: (SecurityReportSection & { vendor: SecurityVendor; otherVendor: string })[]
  /** Empty when the guard checked none. */
  fireExtinguishers: (SecurityReportSection & { extinguisherType: ExtinguisherType })[]
  employeeCheck: SecurityReportSection
  submittedByName: string | null
  submittedByRoleId: Role
}
