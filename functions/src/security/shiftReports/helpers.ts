import { AppError } from '../../lib'
import { EXTINGUISHER_TYPES } from '../fireExtinguishers/helpers'

/**
 * security-shift-report.md §3. The option ids are mirrored in
 * src/features/security/shiftReports/securityShiftReportFormat.ts, which also
 * holds their labels.
 */
export const REPORT_OUTLETS = ['nourish_ungasan', 'nourish_uluwatu', 'nourish_berawa'] as const
export const REPORT_SHIFTS = ['morning', 'middle', 'afternoon', 'night'] as const
export const REPORT_AREAS = ['restaurant', 'parking', 'waterTank'] as const
export const REPORT_VENDORS = ['water', 'gas', 'waste', 'pestControl', 'other'] as const

/** Per area, vendor visit or check. */
export const MAX_SECTION_PHOTOS = 3
const MAX_NOTES = 1000
const MAX_OTHER_VENDOR = 100
/** Vendors and extinguisher types can repeat in one shift, so this is a sanity cap, not a rule. */
const MAX_ENTRIES = 10

export interface SectionInput {
  notes: string
  photoFileIds: string[]
}

export interface ReportFields {
  outletId: string
  shift: string
  areas: (SectionInput & { area: string })[]
  vendorVisits: (SectionInput & { vendor: string; otherVendor: string })[]
  fireExtinguishers: (SectionInput & { extinguisherType: string })[]
  employeeCheck: SectionInput
}

export function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function oneOf(value: unknown, options: readonly string[], label: string): string {
  if (typeof value !== 'string' || !options.includes(value)) {
    throw new AppError('invalid-argument', `Choose a valid ${label}.`)
  }
  return value
}

export function section(value: unknown): SectionInput {
  const raw = (value ?? {}) as { notes?: unknown; photoFileIds?: unknown }
  const photoFileIds = raw.photoFileIds ?? []
  if (
    !Array.isArray(photoFileIds) ||
    !photoFileIds.every((id) => typeof id === 'string' && /^[A-Za-z0-9_-]+$/.test(id))
  ) {
    throw new AppError('invalid-argument', 'photoFileIds must be a list of file ids.')
  }
  if (photoFileIds.length > MAX_SECTION_PHOTOS) {
    throw new AppError('invalid-argument', `Each part of the report can have at most ${MAX_SECTION_PHOTOS} photos.`)
  }
  return { notes: text(raw.notes, MAX_NOTES), photoFileIds }
}

/** A part that was picked, or is required, but has nothing recorded says nothing about the shift. */
function filledSection(value: unknown, subject: string): SectionInput {
  const result = section(value)
  if (!result.notes && result.photoFileIds.length === 0) {
    throw new AppError('invalid-argument', `Add a photo or a note for ${subject}.`)
  }
  return result
}

/** Which vendor or supplier it was; only "other" keeps a typed name. */
export function vendorFields(row: Record<string, unknown>): { vendor: string; otherVendor: string } {
  const vendor = oneOf(row.vendor, REPORT_VENDORS, 'vendor')
  const otherVendor = vendor === 'other' ? text(row.otherVendor, MAX_OTHER_VENDOR) : ''
  if (vendor === 'other' && !otherVendor) {
    throw new AppError('invalid-argument', 'Write which vendor or supplier it was.')
  }
  return { vendor, otherVendor }
}

function list(value: unknown, label: string): Record<string, unknown>[] {
  const rows = value ?? []
  if (!Array.isArray(rows)) throw new AppError('invalid-argument', `${label} must be a list.`)
  return rows.map((row) => (row ?? {}) as Record<string, unknown>)
}

/**
 * Shape and completeness only. The photo ids are checked against the `files`
 * collection by the callable.
 */
export function validateReportFields(input: Record<string, unknown>): ReportFields {
  const outletId = oneOf(input.outletId, REPORT_OUTLETS, 'outlet')
  const shift = oneOf(input.shift, REPORT_SHIFTS, 'shift')

  const areas = list(input.areas, 'areas').map((row) => ({
    area: oneOf(row.area, REPORT_AREAS, 'area'),
    ...filledSection(row, 'each area'),
  }))
  if (areas.length === 0) {
    throw new AppError('invalid-argument', 'Report on at least one area.')
  }
  if (new Set(areas.map((row) => row.area)).size !== areas.length) {
    throw new AppError('invalid-argument', 'Each area can only be reported once.')
  }

  // The form no longer sends these (vendor-loading-assist.md), but an installed
  // app that hasn't updated yet still does.
  const vendorVisits = list(input.vendorVisits, 'vendorVisits').map((row) => ({
    ...vendorFields(row),
    ...filledSection(row, 'each vendor'),
  }))
  if (vendorVisits.length > MAX_ENTRIES) {
    throw new AppError('invalid-argument', `A report can have at most ${MAX_ENTRIES} vendor visits.`)
  }

  const fireExtinguishers = list(input.fireExtinguishers, 'fireExtinguishers').map((row) => ({
    extinguisherType: oneOf(row.extinguisherType, EXTINGUISHER_TYPES, 'fire extinguisher type'),
    ...filledSection(row, 'each fire extinguisher'),
  }))
  if (fireExtinguishers.length > MAX_ENTRIES) {
    throw new AppError('invalid-argument', `A report can have at most ${MAX_ENTRIES} fire extinguishers.`)
  }

  return {
    outletId,
    shift,
    areas,
    vendorVisits,
    fireExtinguishers,
    employeeCheck: filledSection(input.employeeCheck, 'the employee check'),
  }
}
