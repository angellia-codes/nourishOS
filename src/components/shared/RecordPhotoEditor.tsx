import { useState } from 'react'
import { Button } from '@/components/ui'
import { useStampedPhotos, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { RecordPhotos } from './RecordPhotos'
import { StampedPhotoField } from './StampedPhotoField'

interface RecordPhotoEditorProps {
  module: string
  resourceType: string
  resourceId: string
  label: string
  /** First lines of the stamp, outlet first. */
  stampLines: string[]
  max?: number
}

/** A saved record's photos, plus adding stamped ones from the camera or a file. */
export function RecordPhotoEditor({ module, resourceType, resourceId, label, stampLines, max }: RecordPhotoEditorProps) {
  useLang()
  const toast = useToast()
  const photos = useStampedPhotos(module)
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    try {
      await photos.uploadAll(resourceType, resourceId)
      photos.clear()
      toast.success(tx('Photo saved.'))
    } catch {
      toast.error(tx('A photo did not upload. Check the connection and save again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <RecordPhotos resourceType={resourceType} resourceId={resourceId} label={label} canRemove />
      <StampedPhotoField
        photos={photos}
        slot={resourceType}
        label={label}
        stampLines={stampLines}
        max={max}
        allowFiles
        disabled={saving}
      />
      {photos.photos.length > 0 && (
        <Button
          type="button"
          className="self-start"
          loading={saving}
          disabled={photos.stampingSlot !== null}
          onClick={() => void handleSave()}
        >
          {photos.photos.length === 1 ? tx('Save photo') : tx('Save photos')}
        </Button>
      )}
    </div>
  )
}
