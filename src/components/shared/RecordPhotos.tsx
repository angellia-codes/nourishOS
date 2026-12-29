import { X } from 'lucide-react'
import { Button } from '@/components/ui'
import { COLLECTIONS, ROLES } from '@/constants'
import { useAuth, useFirestoreQuery, useRole, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { where, orderBy } from '@/services/firestore'
import { fileService } from '@/services/shared'
import type { FileMetadata } from '@/types'
import { StoredPhoto } from './StoredPhoto'

interface RecordPhotosProps {
  resourceType: string
  resourceId: string
  label: string
  /** Offers remove on the photos this user may delete. Mirrors the deleteFile callable: own uploads, or a cross-outlet role. */
  canRemove?: boolean
}

/** Every stored photo of one record, found through the generic `files` convention. Renders nothing if there are none. */
export function RecordPhotos({ resourceType, resourceId, label, canRemove }: RecordPhotosProps) {
  useLang()
  const toast = useToast()
  const { profile } = useAuth()
  const { isAnyRole } = useRole()
  const canRemoveAny = isAnyRole([ROLES.SUPER_ADMIN, ROLES.DIRECTOR, ROLES.GENERAL_MANAGER])
  const { data: files, error } = useFirestoreQuery<FileMetadata>(
    COLLECTIONS.FILES,
    [
      where('resourceType', '==', resourceType),
      where('resourceId', '==', resourceId),
      where('fileStatus', '==', 'available'),
      orderBy('createdAt', 'desc'),
    ],
    [resourceType, resourceId],
  )

  async function handleRemove(fileId: string) {
    try {
      await fileService.deleteFile(fileId)
      toast.success(tx('Photo removed.'))
    } catch {
      toast.error(tx('Failed to remove the photo.'))
    }
  }

  if (error) return <p className="text-xs text-muted-foreground">{tx('Photos could not be loaded.')}</p>
  if (files.length === 0) return null

  return (
    <ul className="grid grid-cols-3 gap-2">
      {files.map((file, index) => (
        <li key={file.id} className="relative">
          <StoredPhoto storagePath={file.storagePath} alt={tx('{label}, photo {value}', { label, value: index + 1 })} />
          {canRemove && (canRemoveAny || file.createdBy === profile?.uid) && (
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="absolute right-1 top-1 h-8 w-8"
              aria-label={tx('Remove saved photo {value}: {label}', { value: index + 1, label })}
              onClick={() => void handleRemove(file.id)}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}
