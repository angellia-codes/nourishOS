import { useRef } from 'react'
import { Camera, ImagePlus, X } from 'lucide-react'
import { Button } from '@/components/ui'
import { useToast, type StampedPhotos } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'

interface StampedPhotoFieldProps {
  photos: StampedPhotos
  slot: string
  /** What is being photographed, for the button's accessible name and the image alt text. */
  label: string
  /** Replaces "Take photo" where a page has more than one camera button. */
  buttonLabel?: string
  /** First lines of the stamp, outlet first. Time, uploader and position are added after them. */
  stampLines: string[]
  max?: number
  /** Also offers existing photo files. Off where the photo must be taken on the spot. */
  allowFiles?: boolean
  /** Something the stamp needs isn't known yet, or the page is saving. */
  disabled?: boolean
}

/** Desktop browsers ignore `capture` and open the file picker, so what they return is a file, not a fresh shot. */
const OPENS_CAMERA = 'capture' in HTMLInputElement.prototype

/** Camera button plus previews of the stamped photos not yet uploaded. */
export function StampedPhotoField({ photos, slot, label, buttonLabel, stampLines, max = 3, allowFiles, disabled }: StampedPhotoFieldProps) {
  useLang()
  const toast = useToast()
  const cameraRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const taken = photos.photos.filter((photo) => photo.slot === slot)

  async function addFiles(files: File[]) {
    const room = max - taken.length
    if (files.length > room) toast.warning(tx('Only {room} more {value} here.', { room, value: room === 1 ? tx('photo fits') : tx('photos fit') }))
    for (const file of files.slice(0, room)) await photos.take(slot, file, stampLines, 'file')
  }

  return (
    <div className="flex flex-col gap-2">
      {taken.length > 0 && (
        <ul className={max === 1 ? 'grid grid-cols-1' : 'grid grid-cols-3 gap-2'}>
          {taken.map((photo, index) => (
            <li key={photo.id} className="relative">
              <a href={photo.previewUrl} target="_blank" rel="noopener noreferrer">
                <img
                  src={photo.previewUrl}
                  alt={tx('{label}, photo {value}', { label, value: index + 1 })}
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
                aria-label={tx('Remove photo {value}: {label}', { value: index + 1, label })}
                onClick={() => photos.remove(photo)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {taken.length < max && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={disabled || photos.stampingSlot !== null}
            loading={photos.stampingSlot === slot}
            aria-label={buttonLabel && taken.length === 0 ? undefined : tx('Take photo: {label}', { label })}
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            {taken.length === 0 ? (buttonLabel ?? tx('Take photo')) : tx('Add another photo')}
          </Button>
          {allowFiles && (
            <Button
              type="button"
              variant="secondary"
              disabled={disabled || photos.stampingSlot !== null}
              aria-label={tx('Choose files: {label}', { label })}
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {tx('Choose files')}
            </Button>
          )}
        </div>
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
          if (file) void photos.take(slot, file, stampLines, allowFiles && !OPENS_CAMERA ? 'file' : 'camera')
        }}
      />
      {allowFiles && (
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            void addFiles(files)
          }}
        />
      )}
    </div>
  )
}
