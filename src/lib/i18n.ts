import { useLanguageStore } from '@/store/languageStore'

/**
 * App-wide EN/ID copy. STYLE_GUIDE.md "Bilingual constraints": user-facing
 * labels are `{id, en}` pairs — `Bilingual` (position.types.ts) and the Bible's
 * strings use the same shape, so `t()` takes any of them.
 */
export type Lang = 'en' | 'id'

export interface Pair {
  en: string
  id: string
}

export const t = (pair: Pair, lang: Lang) => pair[lang]

/** For pairs whose `id` may not be translated yet (training titles before the O4 pass). */
export const tOrEn = (pair: { en: string; id: string | null } | null | undefined, lang: Lang) =>
  (pair && (pair[lang] || pair.en)) ?? ''

export const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))

/** Returns a primitive, so it is safe in dependency arrays. */
export const useLang = () => useLanguageStore((s) => s.lang)

interface ServerPattern {
  match: RegExp
  id: string
}

/** Indonesian dictionary, keyed by the English text. Filled by `loadDictionary`. */
let dictionary: Record<string, string> = {}
/** `{1}`-style server text, compiled so the values inside it can be read back out. */
let messagePatterns: ServerPattern[] = []
let errorPatterns: ServerPattern[] = []

const compile = (entries: Record<string, string>): ServerPattern[] =>
  Object.entries(entries)
    .filter(([en]) => /\{\d+\}/.test(en))
    .sort(([a], [b]) => b.length - a.length)
    .map(([en, id]) => ({
      match: new RegExp(`^${en.split(/\{\d+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)')}$`),
      id,
    }))

export const setDictionary = (
  pages: Record<string, string>,
  messages: Record<string, string>,
  errors: Record<string, string>
) => {
  dictionary = { ...errors, ...messages, ...pages }
  messagePatterns = compile(messages)
  errorPatterns = compile(errors)
}

type TxValues = Record<string, string | number | boolean | null | undefined>

/**
 * Module-page copy, keyed by its English text: `tx('Save')`,
 * `tx('{count} candidates', { count })`. The Indonesian lives in `src/i18n/id/`
 * and `npm run check` fails when an entry is missing. English is the fallback. When one
 * English word needs two translations, add a `::context` suffix: `tx('Open::verb')`.
 *
 * It reads the current language when called, so call it while rendering (never at
 * module level; use `txMap` or a getter there) and call `useLang()` in the same
 * component, which is what re-renders it when the language is switched.
 */
export function tx(en: string, values?: TxValues): string {
  const template = (useLanguageStore.getState().lang === 'id' && dictionary[en]) || en.split('::')[0]
  if (!values) return template
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    if (!(key in values)) return match
    const value = values[key]
    return value == null || typeof value === 'boolean' ? '' : String(value)
  })
}

function txPattern(text: string, patterns: ServerPattern[]): string {
  if (useLanguageStore.getState().lang !== 'id') return text
  if (dictionary[text]) return dictionary[text]
  for (const { match, id } of patterns) {
    const values = match.exec(text)
    if (values) return id.replace(/\{(\d+)\}/g, (_, index: string) => values[Number(index)] ?? '')
  }
  return text
}

/** Notification and task text the backend wrote in English. Text a person typed comes back as it is. */
export const txServer = (text: string) => txPattern(text, messagePatterns)

/** A callable's error message. Separate from `txServer` because "{1} is required." would also match a task title. */
export const txError = (text: string) => txPattern(text, [...errorPatterns, ...messagePatterns])

/** Marks English that is stored or sent as-is and translated with `tx(value)` only where it is shown. */
export const txKey = (en: string) => en

const englishLabels = new WeakMap<object, Record<string, string>>()

/** The English labels behind a `txMap`, for files that must read the same in either language (CSV import/export). */
export const inEnglish = <T extends Record<string, string>>(labels: T) => (englishLabels.get(labels) ?? labels) as T

/** A module-level `value -> label` map whose labels follow the current language at each read. */
export function txMap<T extends Record<string, string>>(labels: T): { [K in keyof T]: string } {
  const translated = {} as { [K in keyof T]: string }
  for (const key of Object.keys(labels) as (keyof T)[]) {
    Object.defineProperty(translated, key, { enumerable: true, get: () => tx(labels[key]) })
  }
  englishLabels.set(translated, labels)
  return translated
}

/** Locale for dates and month names. Numbers and rupiah are always `id-ID`. */
export const dateLocale = () => (useLanguageStore.getState().lang === 'id' ? 'id-ID' : 'en-GB')
