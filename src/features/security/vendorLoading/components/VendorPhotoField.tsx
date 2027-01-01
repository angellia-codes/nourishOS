import { StampedPhotoField } from '@/components/shared'
import { outletName } from '@/features/security/securityFormat'
import type { StampedPhotos } from '@/hooks'
import { inEnglish, tx, useLang } from '@/lib/i18n'
import type { SecurityVendor } from '@/types'
import { MAX_SECTION_PHOTOS, VENDOR_LABELS, vendorName } from '../../shiftReports/securityShiftReportFormat'

export type VendorStep = 'in' | 'out'

interface VendorPhotoFieldProps {
  step: VendorStep
  photos: StampedPhotos
  outletId: string
  vendor: SecurityVendor | ''
  otherVendor: string
  disabled: boolean
}

/** The camera button for one step. Its photos are kept under the step's name. */
export function VendorPhotoField({ step, photos, outletId, vendor, otherVendor, disabled }: VendorPhotoFieldProps) {
  useLang()
  const named = vendor !== '' && (vendor !== 'other' || otherVendor.trim() !== '')
  const value = vendor ? vendorName({ vendor, otherVendor }) : ''
  // Stamps are always in English, whatever language the page is in.
  const stampVendor = vendor === 'other' ? otherVendor.trim() : vendor && inEnglish(VENDOR_LABELS)[vendor]
  return (
    <StampedPhotoField
      photos={photos}
      slot={step}
      label={step === 'in' ? tx('Vendor in: {value}', { value }) : tx('Vendor out: {value}', { value })}
      buttonLabel={step === 'in' ? tx('Take photo for vendor in') : tx('Take photo for vendor out')}
      stampLines={[outletName(outletId), `Vendor ${step}: ${stampVendor}`]}
      max={MAX_SECTION_PHOTOS}
      disabled={disabled || !outletId || !named}
    />
  )
}
