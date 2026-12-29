import { dateLocale, tOrEn, txMap, type Lang } from '@/lib/i18n'
import type { Bilingual, ImprovementCategory } from '@/types'

export const CATEGORY_LABELS = txMap<Record<ImprovementCategory, string>>({
  foh: 'Front of House',
  boh: 'Back of House',
  bakery: 'Bakery',
  wholefood: 'Wholefood',
  office: 'Office',
  cleaning: 'Cleaning',
  utilities: 'Utilities',
  security: 'Security',
})

/** The reader's language, or English while the Indonesian line is empty. */
export const line = (text: Bilingual, lang: Lang) => tOrEn({ en: text.en, id: text.id || null }, lang)

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(dateLocale(), { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

/** "Friday, 1 January" */
export const longDate = (date: string) => format(date, { weekday: 'long', day: 'numeric', month: 'long' })
/** "January 2027" from 'YYYY-MM' */
export const monthName = (month: string) => format(`${month}-01`, { month: 'long', year: 'numeric' })
