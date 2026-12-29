import { useEffect, useRef, useState } from 'react'
import { ROLE_LABELS } from '@/constants'
import { fileService } from '@/services/shared'
import { formatStampTime, readPhotoTakenAt, stampImage } from '@/utils'
import { useAuth } from './useAuth'
import { useToast } from './useToast'
import { tx } from '@/lib/i18n'

export type PhotoSource = 'camera' | 'file'

/** A stamped photo held on the device until the record is saved. */
export interface DraftPhoto {
  id: string
  /** Which photo field on the page it belongs to. */
  slot: string
  file: File
  previewUrl: string
}

/** A chosen file can be older than its upload, so its stamp never presents the upload time as the time taken. */
async function stampTimeLines(photo: File, source: PhotoSource, now: Date): Promise<string[]> {
  if (source === 'camera') return [formatStampTime(now)]
  const takenAt = await readPhotoTakenAt(photo)
  return takenAt
    ? [`Taken ${takenAt} (from the photo file)`, `Uploaded ${formatStampTime(now)}`]
    : [`Uploaded ${formatStampTime(now)} (date taken not recorded)`]
}

/**
 * Stamped photos for one page, filed under `module`. Each is stamped as it is
 * added with the caller's lines (outlet first), the WITA time, and the
 * uploader's name and position, then uploaded when the page saves.
 */
export function useStampedPhotos(module: string) {
  const { profile } = useAuth()
  const toast = useToast()
  const [photos, setPhotos] = useState<DraftPhoto[]>([])
  const [stampingSlot, setStampingSlot] = useState<string | null>(null)
  // Photo id -> uploaded file id, so retrying a failed save doesn't upload the same photo twice.
  const uploaded = useRef(new Map<string, string>())
  const previewUrls = useRef(new Set<string>())

  useEffect(() => {
    const urls = previewUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  async function take(slot: string, photo: File, lines: string[], source: PhotoSource = 'camera') {
    if (!profile) return
    const now = new Date()
    setStampingSlot(slot)
    try {
      const stamped = await stampImage(photo, {
        lines: [
          ...lines,
          ...(await stampTimeLines(photo, source, now)),
          `${profile.displayName} · ${ROLE_LABELS[profile.roleId] ?? profile.roleId}`,
        ],
        maxDimension: 1600,
      })
      const file = new File([stamped], `${slot}-${now.getTime()}.jpg`, { type: 'image/jpeg' })
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      setPhotos((prev) => [...prev, { id: crypto.randomUUID(), slot, file, previewUrl }])
    } catch {
      toast.error(
        source === 'camera'
          ? tx('That photo could not be used. Please take it again.')
          : tx('{name} could not be used. Choose a JPG or PNG photo.', { name: photo.name }),
      )
    } finally {
      setStampingSlot(null)
    }
  }

  function discard(removed: DraftPhoto[]) {
    removed.forEach(({ previewUrl }) => {
      URL.revokeObjectURL(previewUrl)
      previewUrls.current.delete(previewUrl)
    })
    setPhotos((prev) => prev.filter((photo) => !removed.includes(photo)))
  }

  /** Uploads whatever hasn't been uploaded yet and returns the file ids per slot. Throws if any photo fails. */
  async function uploadAll(resourceType: string, resourceId: string): Promise<Record<string, string[]>> {
    // allSettled, not all: a retry must not start while other photos are still uploading.
    const results = await Promise.allSettled(
      photos.map(async (photo) => {
        let fileId = uploaded.current.get(photo.id)
        if (!fileId) {
          const result = await fileService.uploadFile({ file: photo.file, module, resourceType, resourceId })
          // uploadFile is typed as FileMetadata but the callable returns {fileId}.
          fileId = (result as unknown as { fileId: string }).fileId
          uploaded.current.set(photo.id, fileId)
        }
        return { slot: photo.slot, fileId }
      }),
    )
    const fileIds: Record<string, string[]> = {}
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason
      ;(fileIds[result.value.slot] ??= []).push(result.value.fileId)
    }
    return fileIds
  }

  return {
    photos,
    stampingSlot,
    take,
    remove: (photo: DraftPhoto) => discard([photo]),
    /** Drops every photo, or only one slot's. */
    clear: (slot?: string) => discard(slot ? photos.filter((photo) => photo.slot === slot) : photos),
    uploadAll,
  }
}

export type StampedPhotos = ReturnType<typeof useStampedPhotos>
