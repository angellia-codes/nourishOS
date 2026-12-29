import { callFunction } from '@/services/api'
import { getDocument, subscribeToCollection, where, orderBy, limit } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type { ExtinguisherType, SecurityArea, SecurityShift, SecurityShiftReport, SecurityVendor } from '@/types'
import type { Unsubscribe } from '@/services/firestore'

interface SectionInput {
  notes: string
  photoFileIds: string[]
}

export interface SubmitSecurityShiftReportInput {
  /** Chosen by the client because the photos are uploaded against it first. Reuse it when retrying. */
  reportId: string
  outletId: string
  shift: SecurityShift
  areas: (SectionInput & { area: SecurityArea })[]
  vendorVisits: (SectionInput & { vendor: SecurityVendor; otherVendor: string })[]
  fireExtinguishers: (SectionInput & { extinguisherType: ExtinguisherType })[]
  employeeCheck: SectionInput
}

export function submitSecurityShiftReport(input: SubmitSecurityShiftReportInput): Promise<{ reportId: string }> {
  return callFunction('submitSecurityShiftReport', input)
}

/** The list shows the newest reports only; three outlets on four shifts file thousands a year. */
export const LIST_LIMIT = 100

export function subscribeToReports(
  onChange: (reports: SecurityShiftReport[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<SecurityShiftReport>(
    COLLECTIONS.SECURITY_SHIFT_REPORTS,
    [where('isArchived', '==', false), orderBy('createdAt', 'desc'), limit(LIST_LIMIT)],
    onChange,
    onError,
  )
}

export function getReport(reportId: string): Promise<SecurityShiftReport | null> {
  return getDocument<SecurityShiftReport>(COLLECTIONS.SECURITY_SHIFT_REPORTS, reportId)
}
