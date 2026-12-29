import { tx } from '@/lib/i18n'

/**
 * Mirrors functions/src/lib/checklist.ts — see that file for why these are a
 * code table, not an admin-editable doc.
 *
 * These used to back the standalone Opening/Closing Checklists pages. Those
 * were absorbed into the Shift Report (opening_closing_shift_report_template.md
 * §7), so the tables survive as one section of that form; the closing list is
 * the template's own ten items, and the opening list is the original six the
 * template never replaced.
 */
export interface ChecklistItem {
  id: string
  label: string
}

export const OPENING_CHECKLIST_ITEMS: ChecklistItem[] = [
  { id: 'lights_on', get label() { return tx('Turn on all lights and signage') } },
  { id: 'equipment_check', get label() { return tx('Check all equipment is functioning') } },
  { id: 'stock_check', get label() { return tx('Verify opening stock levels') } },
  { id: 'cleanliness_check', get label() { return tx('Confirm cleanliness of the outlet') } },
  { id: 'cash_float', get label() { return tx('Count and confirm the cash float') } },
  { id: 'staff_briefing', get label() { return tx("Brief staff on the day's priorities") } },
]

/** opening_closing_shift_report_template.md §7 — Closing Checklist, verbatim. */
export const CLOSING_CHECKLIST_ITEMS: ChecklistItem[] = [
  { id: 'outlet_cleaned', get label() { return tx('Outlet cleaned and organized') } },
  { id: 'kitchen_secured', get label() { return tx('Kitchen cleaned and secured') } },
  { id: 'bar_secured', get label() { return tx('Bar cleaned and secured') } },
  { id: 'equipment_off', get label() { return tx('Equipment switched off / secured') } },
  { id: 'chiller_checked', get label() { return tx('Chiller / freezer checked') } },
  { id: 'stock_updated', get label() { return tx('Stock / N/A items updated') } },
  { id: 'cashier_closed', get label() { return tx('Cashier closing completed') } },
  { id: 'maintenance_reported', get label() { return tx('Maintenance issues reported') } },
  { id: 'handover_done', get label() { return tx('Important information handed over to next shift') } },
  { id: 'outlet_secured', get label() { return tx('Outlet secured') } },
]

export function checklistItemsFor(type: 'opening' | 'closing'): ChecklistItem[] {
  return type === 'opening' ? OPENING_CHECKLIST_ITEMS : CLOSING_CHECKLIST_ITEMS
}
