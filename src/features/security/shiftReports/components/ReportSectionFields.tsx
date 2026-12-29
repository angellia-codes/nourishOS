import { Label, Textarea } from '@/components/ui'
import { StampedPhotoField } from '@/components/shared'
import type { StampedPhotos } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import { MAX_SECTION_PHOTOS } from '../securityShiftReportFormat'

interface ReportSectionFieldsProps {
  photos: StampedPhotos
  /** Identifies this section's photos on the page. */
  slot: string
  /** What is being reported, for the stamp and the accessible names. */
  label: string
  outlet: string
  notes: string
  onNotesChange: (notes: string) => void
  /** The camera waits for whatever the stamp needs. Notes stay open. */
  cameraDisabled: boolean
  disabled: boolean
}

/** The camera button and notes box every part of the report shares. */
export function ReportSectionFields({
  photos,
  slot,
  label,
  outlet,
  notes,
  onNotesChange,
  cameraDisabled,
  disabled,
}: ReportSectionFieldsProps) {
  useLang()
  return (
    <>
      <StampedPhotoField
        photos={photos}
        slot={slot}
        label={label}
        stampLines={[outlet, label]}
        max={MAX_SECTION_PHOTOS}
        disabled={cameraDisabled || disabled}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`notes-${slot}`}>{tx('Notes')}</Label>
        <Textarea
          id={`notes-${slot}`}
          className="min-h-20"
          value={notes}
          maxLength={1000}
          disabled={disabled}
          onChange={(e) => onNotesChange(e.target.value)}
        />
      </div>
    </>
  )
}
