import { txMap } from '@/lib/i18n'
import { PUBLIC_HOLIDAYS } from '../../../welcome/src/content/holidays'

export type HolidayAudience = 'all' | 'hindu' | 'nonHindu'

export interface CalendarHoliday {
  /** 'YYYY-MM-DD' */
  date: string
  name: string
  audience: HolidayAudience
}

export const HOLIDAY_AUDIENCE_LABELS: Record<HolidayAudience, string> = txMap({
  all: 'All employees',
  hindu: 'Hindu',
  nonHindu: 'Non-Hindu',
})

const isIn = (list: { date: string; name: string }[], holiday: { date: string; name: string }) =>
  list.some((h) => h.date === holiday.date && h.name === holiday.name)

/** The signed company list, in date order; a holiday on both lists appears once, for all employees. */
export const CALENDAR_HOLIDAYS: CalendarHoliday[] = [
  ...PUBLIC_HOLIDAYS.hindu.map((h) => ({ ...h, audience: isIn(PUBLIC_HOLIDAYS.nonHindu, h) ? ('all' as const) : ('hindu' as const) })),
  ...PUBLIC_HOLIDAYS.nonHindu.filter((h) => !isIn(PUBLIC_HOLIDAYS.hindu, h)).map((h) => ({ ...h, audience: 'nonHindu' as const })),
].sort((a, b) => a.date.localeCompare(b.date))

export function holidaysOn(date: string): CalendarHoliday[] {
  return CALENDAR_HOLIDAYS.filter((h) => h.date === date)
}
