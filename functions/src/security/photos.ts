import { db, COLLECTIONS, AppError } from '../lib'

/**
 * The storage path of each photo, from the file's own record. Only the
 * caller's own uploads for this record count, so it can't be made to show
 * another record's file.
 */
export async function storedPhotoPaths(
  photoFileIds: string[],
  resourceType: string,
  resourceId: string,
  uid: string,
): Promise<Map<string, string>> {
  const fileIds = [...new Set(photoFileIds)]
  const paths = new Map<string, string>()
  if (fileIds.length === 0) return paths
  const files = await db.getAll(...fileIds.map((fileId) => db.collection(COLLECTIONS.FILES).doc(fileId)))
  for (const file of files) {
    const data = file.data()
    if (
      !data ||
      data.createdBy !== uid ||
      data.module !== 'security' ||
      data.resourceType !== resourceType ||
      data.resourceId !== resourceId
    ) {
      throw new AppError('invalid-argument', 'A photo was not found. Please take it again.')
    }
    paths.set(file.id, data.storagePath as string)
  }
  return paths
}
