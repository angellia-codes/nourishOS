import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button, Label, Select } from '@/components/ui'
import { tx, useLang } from '@/lib/i18n'

interface ReportEntryProps<T extends string> {
  slot: string
  label: string
  placeholder: string
  value: T | ''
  options: readonly T[]
  optionLabels: Record<T, string>
  onChange: (value: T | '') => void
  /** The choice is stamped on this entry's photos, so it can't change under them. */
  locked: boolean
  /** Left out when this is the only entry. */
  onRemove?: () => void
  removeDisabled: boolean
  /** The rest of the entry: photos, notes and anything the choice needs. */
  children: ReactNode
}

/** One repeatable part of the report: a dropdown saying what it is about, then its photos and notes. */
export function ReportEntry<T extends string>({
  slot,
  label,
  placeholder,
  value,
  options,
  optionLabels,
  onChange,
  locked,
  onRemove,
  removeDisabled,
  children,
}: ReportEntryProps<T>) {
  useLang()
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-3">
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor={slot}>{label}</Label>
          <Select id={slot} value={value} disabled={locked} onChange={(e) => onChange(e.target.value as T | '')}>
            <option value="">{placeholder}</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {optionLabels[option]}
              </option>
            ))}
          </Select>
        </div>
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={removeDisabled}
            aria-label={tx('Remove {value}', { value: value ? optionLabels[value] : label.toLowerCase() })}
            onClick={onRemove}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
      {children}
    </div>
  )
}
