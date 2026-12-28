import { useRef } from 'react'
import { Camera, X } from 'lucide-react'
import { Button } from '@/components/ui'
import type { StampedPhotos } from '../useStampedPhotos'

interface StampedPhotoFieldProps {
  photos: StampedPhotos
  slot: string
  /** What is being photographed, for the button's accessible name and the image alt text. */
  label: string
  /** First lines of the stamp, outlet first. Time, uploader and position are added after them. */
  stampLines: string[]
  max?: number
  /** Something the stamp needs isn't known yet, or the page is saving. */
  disabled?: boolean
}

/** Camera button plus previews of the stamped photos not yet uploaded. */
export function StampedPhotoField({ photos, slot, label, stampLines, max = 3, disabled }: StampedPhotoFieldProps) {
  const cameraRef = useRef<HTMLInputElement>(null)
  const taken = photos.photos.filter((photo) => photo.slot === slot)

  return (
    <div className="flex flex-col gap-2">
      {taken.length > 0 && (
        <ul className={max === 1 ? 'grid grid-cols-1' : 'grid grid-cols-3 gap-2'}>
          {taken.map((photo, index) => (
            <li key={photo.id} className="relative">
              <a href={photo.previewUrl} target="_blank" rel="noopener noreferrer">
                <img
                  src={photo.previewUrl}
                  alt={`${label}, photo ${index + 1}`}
                  className={
                    max === 1
                      ? 'w-full rounded-md border border-border'
                      : 'aspect-square w-full rounded-md border border-border object-cover object-bottom'
                  }
                />
              </a>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-1 top-1 h-8 w-8"
                disabled={disabled}
                aria-label={`Remove photo ${index + 1}: ${label}`}
                onClick={() => photos.remove(photo)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {taken.length < max && (
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          disabled={disabled || photos.stampingSlot !== null}
          loading={photos.stampingSlot === slot}
          aria-label={`Take photo: ${label}`}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          {taken.length === 0 ? 'Take photo' : 'Add another photo'}
        </Button>
      )}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Cleared so retaking after a remove fires change even for the same file name.
          e.target.value = ''
          if (file) void photos.take(slot, file, stampLines)
        }}
      />
    </div>
  )
}
