import { useRef } from 'react'
import { Camera, Check, Circle, X } from 'lucide-react'
import { Button, Textarea } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'
import { MAX_CHECKLIST_PHOTOS } from '../shiftReportFormat'

/** A stamped photo held on the device until the report is submitted. */
export interface DraftPhoto {
  id: string
  file: File
  previewUrl: string
}

export interface ChecklistItemDraft {
  notes: string
  photos: DraftPhoto[]
}

export const BLANK_ITEM_DRAFT: ChecklistItemDraft = { notes: '', photos: [] }

interface ChecklistItemFieldProps {
  id: string
  label: string
  done: boolean
  draft: ChecklistItemDraft
  /** A photo for this item is being stamped. */
  stamping: boolean
  /** No outlet chosen yet (nothing to stamp), or another photo is in progress. */
  cameraDisabled: boolean
  onToggle: () => void
  onNotesChange: (notes: string) => void
  onPhotoTaken: (file: File) => void
  onPhotoRemoved: (photoId: string) => void
}

/** §7: one checklist item with its tick, notes and camera photos. */
export function ChecklistItemField({
  id,
  label,
  done,
  draft,
  stamping,
  cameraDisabled,
  onToggle,
  onNotesChange,
  onPhotoTaken,
  onPhotoRemoved,
}: ChecklistItemFieldProps) {
  useLang()
  const cameraRef = useRef<HTMLInputElement>(null)

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <button type="button" aria-pressed={done} onClick={onToggle} className="flex items-center gap-3 py-1 text-left">
        {done ? (
          <Check className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <Circle className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className={done ? 'text-foreground line-through' : 'text-foreground'}>{label}</span>
      </button>

      <Textarea
        id={`sr-notes-${id}`}
        aria-label={tx('Notes: {label}', { label })}
        placeholder={tx('Notes')}
        rows={1}
        maxLength={500}
        className="min-h-[44px]"
        value={draft.notes}
        onChange={(e) => onNotesChange(e.target.value)}
      />

      {draft.photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2">
          {draft.photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              <a href={photo.previewUrl} target="_blank" rel="noopener noreferrer">
                <img
                  src={photo.previewUrl}
                  alt={tx('{label}, photo {value}', { label, value: index + 1 })}
                  className="aspect-square w-full rounded-md border border-border object-cover object-bottom"
                />
              </a>
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-1 top-1 h-8 w-8"
                aria-label={tx('Remove photo {value}: {label}', { value: index + 1, label })}
                onClick={() => onPhotoRemoved(photo.id)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {draft.photos.length < MAX_CHECKLIST_PHOTOS && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="self-start"
          disabled={cameraDisabled}
          loading={stamping}
          aria-label={tx('Take photo: {label}', { label })}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          {draft.photos.length === 0 ? tx('Take photo') : tx('Add another photo')}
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
          if (file) onPhotoTaken(file)
        }}
      />
    </div>
  )
}
