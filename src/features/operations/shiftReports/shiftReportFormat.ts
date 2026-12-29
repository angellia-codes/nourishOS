import { OUTLETS } from '@/constants'
import { tx, txMap } from '@/lib/i18n'
import type { ShiftReport, ShiftReportIssue, ShiftReportType, UnavailableCategory } from '@/types'

/** Same civil-date rendering the rest of Operations uses — Lost & Found re-exports it the same way. */
export { formatReportDate } from '../dailyUpdates/dailyUpdateFormat'

export const REPORT_TYPE_LABELS: Record<ShiftReportType, string> = txMap({
  opening: 'Opening Shift',
  closing: 'Closing Shift',
})

/** opening_closing_shift_report_template.md §3's three N/A tables, collapsed into one categorised list. */
export const UNAVAILABLE_CATEGORY_LABELS: Record<UnavailableCategory, string> = txMap({
  food: 'Food',
  cakeGelato: 'Cake / Gelato',
  beverage: 'Beverage',
})

/** Outlet ids are stored, not names — the feed and detail pages show the label. */
export function outletName(outletId: string): string {
  return OUTLETS.find((outlet) => outlet.id === outletId)?.name ?? outletId
}

/** Photos allowed per checklist item. Mirrored in functions/src/operations/shiftReports/helpers.ts. */
export const MAX_CHECKLIST_PHOTOS = 3

/** Today's business date (WITA), matching the server's todayIso(), which keys the report id. */
export function todayWita(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' })
}

/** The §6 issue fields, in template order, so the feed and the carry-forward banner agree on what "flagged" means. */
export const ISSUE_FIELDS = [
  { key: 'complaints', get label() { return tx('Complaints') } },
  { key: 'customerFeedback', get label() { return tx('Customer feedback') } },
  { key: 'absent', get label() { return tx('Absent') } },
  { key: 'sickLeave', get label() { return tx('Sick leave') } },
  { key: 'permission', get label() { return tx('Permission') } },
  { key: 'maintenance', get label() { return tx('Maintenance') } },
  { key: 'equipment', get label() { return tx('Equipment') } },
  { key: 'hygiene', get label() { return tx('Cleaning / hygiene') } },
  { key: 'stock', get label() { return tx('Stock / inventory') } },
] as const satisfies readonly { key: keyof ShiftReport; label: string }[]

/** Every issue the manager ticked "Yes" on. Drives the feed badges and the closing form's carry-forward card. */
export function flaggedIssues(report: ShiftReport): { label: string; details: string }[] {
  return ISSUE_FIELDS.flatMap(({ key, label }) => {
    const issue = report[key] as ShiftReportIssue | undefined
    return issue?.present ? [{ label, details: issue.details }] : []
  })
}
