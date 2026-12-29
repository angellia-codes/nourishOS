import type { DailyImprovement } from '@/types'
import type { BookLeaf, LeafSpread } from '../bible/book/useBookNavigation'

/**
 * One month is one volume (one-percent-better.md §6): kraft endpaper and
 * contents, then a spread per posted day — poster left, details right — and the
 * back cover. Pure, no React. Page keys come from the date, so a deep link or a
 * remembered page survives posts being added or removed.
 */
export interface ImprovementPage extends BookLeaf {
  type: 'endpaper' | 'contents' | 'poster' | 'details' | 'back'
  post: DailyImprovement | null
}

export const posterKey = (date: string) => `${date}.poster`

export function buildVolume(posts: DailyImprovement[]): { spreads: LeafSpread<ImprovementPage>[]; pages: ImprovementPage[] } {
  let number = 0
  const page = (key: string, type: ImprovementPage['type'], post: DailyImprovement | null = null): ImprovementPage => ({
    key,
    type,
    post,
    number: type === 'endpaper' || type === 'back' ? 0 : ++number,
  })
  const spreads: LeafSpread<ImprovementPage>[] = [
    [page('endpaper', 'endpaper'), page('contents', 'contents')],
    ...posts.map((post): LeafSpread<ImprovementPage> => [page(posterKey(post.date), 'poster', post), page(`${post.date}.details`, 'details', post)]),
    [page('back', 'back'), null],
  ]
  return { spreads, pages: spreads.flat().filter((p): p is ImprovementPage => p !== null) }
}

/** 'YYYY-MM' of a date key. */
export const monthOf = (date: string) => date.slice(0, 7)

export function shiftMonth(month: string, by: 1 | -1): string {
  const [year, index] = month.split('-').map(Number)
  return new Date(Date.UTC(year, index - 1 + by, 1)).toISOString().slice(0, 7)
}

/** "Day 5" is the day of the month, as printed on the posters. */
export const dayNumber = (date: string) => date.slice(8, 10)
