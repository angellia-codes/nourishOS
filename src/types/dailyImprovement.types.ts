import type { BaseDocument } from './firestore.types'
import type { Bilingual } from './position.types'

/** 1% Better Every Day (docs/modules/one-percent-better.md §4). Categories mirror functions/src/documents/dailyImprovements/validate.ts. */
export const IMPROVEMENT_CATEGORIES = [
  'foh',
  'boh',
  'bakery',
  'wholefood',
  'office',
  'cleaning',
  'utilities',
  'security',
] as const
export type ImprovementCategory = (typeof IMPROVEMENT_CATEGORIES)[number]

/** What HR types. An empty `id` means the English line is shown in both languages. */
export interface DailyImprovementFields {
  category: ImprovementCategory
  audience: string
  topic: Bilingual
  doThis: Bilingual
  avoid: Bilingual
  impact: Bilingual
}

/** One post per day; the document id is its date. */
export interface DailyImprovement extends BaseDocument, DailyImprovementFields {
  date: string
  posterFileId: string
  posterPath: string
  publishedAt: string
  publishedBy: string
}
