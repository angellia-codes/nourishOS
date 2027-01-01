import { OUTLETS } from '@/constants'
import { txMap } from '@/lib/i18n'
import type { SecurityArea, SecurityShift, SecurityShiftReport, SecurityVendor } from '@/types'

/**
 * security-shift-report.md §3. Option ids and the photo cap are mirrored in
 * functions/src/security/shiftReports/helpers.ts;
 * functions/test/security-shift-report.test.mjs fails if the two drift.
 */
const REPORT_OUTLET_IDS = ['nourish_ungasan', 'nourish_uluwatu', 'nourish_berawa']

export const REPORT_OUTLETS = OUTLETS.filter((outlet) => REPORT_OUTLET_IDS.includes(outlet.id))

export const SHIFT_LABELS: Record<SecurityShift, string> = txMap({
  morning: 'Morning',
  middle: 'Middle',
  afternoon: 'Afternoon',
  night: 'Night',
})

export const AREA_LABELS: Record<SecurityArea, string> = txMap({
  restaurant: 'Restaurant',
  parking: 'Parking',
  waterTank: 'Water Tank',
})

/** Used by Vendor Loading Assist, and here for older reports. */
export const VENDOR_LABELS: Record<SecurityVendor, string> = txMap({
  water: 'Water',
  gas: 'Gas',
  waste: 'Waste',
  pestControl: 'Pest Control',
  other: 'Other',
})

/** Per area, check, or vendor in/out step. */
export const MAX_SECTION_PHOTOS = 3

export function vendorName({ vendor, otherVendor }: { vendor: SecurityVendor; otherVendor: string }): string {
  return vendor === 'other' && otherVendor.trim() ? otherVendor.trim() : VENDOR_LABELS[vendor]
}

/** Total photos on a report, for the list. */
export function photoCount(report: SecurityShiftReport): number {
  return [...report.areas, ...report.vendorVisits, ...report.fireExtinguishers, report.employeeCheck].reduce(
    (total, section) => total + section.photos.length,
    0,
  )
}
