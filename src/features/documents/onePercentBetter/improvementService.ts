import { callFunction } from '@/services/api'
import { getDocument, limit, orderBy, queryDocuments, subscribeToCollection, where, type Unsubscribe } from '@/services/firestore'
import { fileService } from '@/services/shared'
import { COLLECTIONS } from '@/constants'
import type { DailyImprovement, DailyImprovementFields } from '@/types'

/** Every read and callable for 1% Better Every Day (docs/modules/one-percent-better.md). */

export function subscribeToMonth(
  month: string,
  onChange: (posts: DailyImprovement[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<DailyImprovement>(
    COLLECTIONS.DAILY_IMPROVEMENTS,
    // No month runs past the 31st, and dates compare as text.
    [where('isArchived', '==', false), where('date', '>=', `${month}-01`), where('date', '<=', `${month}-31`), orderBy('date', 'asc')],
    onChange,
    onError,
  )
}

/** The newest post: what the dashboard shows and where the book opens. */
export function subscribeToLatest(
  onChange: (post: DailyImprovement | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return subscribeToCollection<DailyImprovement>(
    COLLECTIONS.DAILY_IMPROVEMENTS,
    [where('isArchived', '==', false), orderBy('date', 'desc'), limit(1)],
    (posts) => onChange(posts[0] ?? null),
    onError,
  )
}

/** The first post ever, which is as far back as the month arrows go. */
export async function getEarliest(): Promise<DailyImprovement | null> {
  const posts = await queryDocuments<DailyImprovement>(COLLECTIONS.DAILY_IMPROVEMENTS, [
    where('isArchived', '==', false),
    orderBy('date', 'asc'),
    limit(1),
  ])
  return posts[0] ?? null
}

/** The live post for one day, or null when that day is free. */
export async function getPost(date: string): Promise<DailyImprovement | null> {
  const post = await getDocument<DailyImprovement>(COLLECTIONS.DAILY_IMPROVEMENTS, date)
  return post && !post.isArchived ? post : null
}

const posterUrls = new Map<string, Promise<string>>()

/** Remembered per session: turning a page mounts it twice, and each path never changes its file. */
export function getPosterUrl(storagePath: string): Promise<string> {
  const known = posterUrls.get(storagePath)
  if (known) return known
  const url = fileService.getFileDownloadUrl(storagePath)
  posterUrls.set(storagePath, url)
  url.catch(() => posterUrls.delete(storagePath))
  return url
}

/** Returns the uploaded file's id. The server checks it was uploaded for this day. */
export async function uploadPoster(date: string, file: File): Promise<string> {
  const { fileId } = (await fileService.uploadFile({
    file,
    module: 'documents',
    resourceType: 'dailyImprovement',
    resourceId: date,
  })) as unknown as { fileId: string }
  return fileId
}

export function publishPost(input: DailyImprovementFields & { date: string; posterFileId: string }): Promise<{ date: string; recipientCount: number }> {
  return callFunction('publishDailyImprovement', input)
}

export function updatePost(input: DailyImprovementFields & { date: string; posterFileId?: string }): Promise<{ date: string }> {
  return callFunction('updateDailyImprovement', input)
}

export function deletePost(date: string): Promise<{ date: string }> {
  return callFunction('deleteDailyImprovement', { date })
}
