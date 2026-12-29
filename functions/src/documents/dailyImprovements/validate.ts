import { AppError } from '../../lib/errors'

/**
 * 1% Better Every Day (docs/modules/one-percent-better.md §4). Pure — no db,
 * so `npm test` covers it without an emulator.
 */

/** The category codes on Angel's content calendar. Mirrored in src/types/dailyImprovement.types.ts. */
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

type Bilingual = { en: string; id: string }

/** A type alias, not an interface: recordAuditEvent's Record<string, unknown> fields need the implicit index signature. */
export type ImprovementFields = {
  category: ImprovementCategory
  audience: string
  topic: Bilingual
  doThis: Bilingual
  avoid: Bilingual
  impact: Bilingual
}

const MAX_TOPIC = 80
const MAX_LINE = 300

/** English is always required; Indonesian falls back to it on the page unless `requireId`. */
function bilingual(raw: unknown, label: string, max: number, requireId = false): Bilingual {
  const value = (raw ?? {}) as { en?: unknown; id?: unknown }
  const en = typeof value.en === 'string' ? value.en.trim() : ''
  const id = typeof value.id === 'string' ? value.id.trim() : ''
  if (!en) throw new AppError('invalid-argument', `${label} (English) is required.`)
  if (requireId && !id) throw new AppError('invalid-argument', `${label} (Indonesian) is required.`)
  if (en.length > max || id.length > max) {
    throw new AppError('invalid-argument', `${label} must be ${max} characters or fewer.`)
  }
  return { en, id }
}

/**
 * The post's date is its document id, so one day can never hold two posts. A
 * future date is refused because publishing notifies everyone at once: a
 * mistyped date would announce a page nobody is meant to see yet.
 */
export function validateDate(raw: unknown, today: string): string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    throw new AppError('invalid-argument', 'Choose a date for this post.')
  }
  const parsed = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw) {
    throw new AppError('invalid-argument', 'Choose a date for this post.')
  }
  if (raw > today) {
    throw new AppError('invalid-argument', 'A post can only be published on its day or later.')
  }
  return raw
}

export function validateFields(raw: unknown): ImprovementFields {
  const input = (raw ?? {}) as Record<string, unknown>
  const category = input.category as ImprovementCategory
  if (!IMPROVEMENT_CATEGORIES.includes(category)) {
    throw new AppError('invalid-argument', 'Choose a category.')
  }
  const audience = typeof input.audience === 'string' ? input.audience.trim() : ''
  if (audience.length > 80) {
    throw new AppError('invalid-argument', 'Role must be 80 characters or fewer.')
  }
  return {
    category,
    audience,
    topic: bilingual(input.topic, 'Topic', MAX_TOPIC, true),
    doThis: bilingual(input.doThis, 'Do', MAX_LINE),
    avoid: bilingual(input.avoid, "Don't", MAX_LINE),
    impact: bilingual(input.impact, 'Why it matters', MAX_LINE),
  }
}

export const POSTER_MODULE = 'documents'
export const POSTER_RESOURCE = 'dailyImprovement'
const POSTER_TYPES = ['jpg', 'jpeg', 'png', 'webp']

/** The poster must be an image uploaded for this very date, not any file id a caller happens to know. */
export function posterPathFrom(file: Record<string, unknown> | undefined, date: string): string {
  if (
    !file ||
    file.fileStatus !== 'available' ||
    file.module !== POSTER_MODULE ||
    file.resourceType !== POSTER_RESOURCE ||
    file.resourceId !== date ||
    typeof file.storagePath !== 'string'
  ) {
    throw new AppError('invalid-argument', 'Upload the poster picture again.')
  }
  if (!POSTER_TYPES.includes(String(file.fileType))) {
    throw new AppError('invalid-argument', 'The poster must be a JPG, PNG or WebP picture.')
  }
  return file.storagePath
}

/** Both languages, because the notification reaches everyone whichever one their app is set to. */
export function notificationMessage(topic: Bilingual): string {
  return topic.id && topic.id !== topic.en ? `${topic.en} · ${topic.id}` : topic.en
}
