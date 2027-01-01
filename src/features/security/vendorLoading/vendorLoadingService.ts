import { callFunction } from '@/services/api'
import { getDocument, subscribeToCollection, where, orderBy, limit } from '@/services/firestore'
import { COLLECTIONS } from '@/constants'
import type { SecurityVendor, VendorLoading } from '@/types'
import type { Unsubscribe } from '@/services/firestore'

interface StepInput {
  notes: string
  photoFileIds: string[]
}

export interface SubmitVendorLoadingInput {
  /** Chosen by the client because the photos are uploaded against it first. Reuse it when retrying. */
  loadingId: string
  outletId: string
  vendor: SecurityVendor
  otherVendor: string
  vendorIn: StepInput
  /** Left out while the vendor is still at the outlet. */
  vendorOut?: StepInput
}

export function submitVendorLoading(input: SubmitVendorLoadingInput): Promise<{ loadingId: string }> {
  return callFunction('submitVendorLoading', input)
}

export function recordVendorOut(loadingId: string, vendorOut: StepInput): Promise<{ loadingId: string }> {
  return callFunction('recordVendorOut', { loadingId, vendorOut })
}

/** The list shows the newest records only. */
export const LIST_LIMIT = 100

export function subscribeToVendorLoadings(
  onChange: (loadings: VendorLoading[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<VendorLoading>(
    COLLECTIONS.VENDOR_LOADINGS,
    [where('isArchived', '==', false), orderBy('createdAt', 'desc'), limit(LIST_LIMIT)],
    onChange,
    onError,
  )
}

export function getVendorLoading(loadingId: string): Promise<VendorLoading | null> {
  return getDocument<VendorLoading>(COLLECTIONS.VENDOR_LOADINGS, loadingId)
}
