import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, Camera } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Spinner, Textarea } from '@/components/ui'
import { useAuth, useToast } from '@/hooks'
import { OUTLETS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { fileService } from '@/services/shared'
import * as lostFoundService from '../lostFoundService'
import { LOST_FOUND_CATEGORY_LABELS, RETENTION_DAYS, VALUE_TIER_LABELS } from '../lostFoundFormat'
import type { LostFoundCategory, LostFoundValueTier } from '@/types'

const TODAY = new Date().toISOString().slice(0, 10)

/** Found Item form — lost-and-found-report.md §3 Sections A–B (claim happens later from the log). */
export function LostFoundFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()

  const [outletId, setOutletId] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<LostFoundCategory>('other')
  const [valueTier, setValueTier] = useState<LostFoundValueTier>('low')
  const [foundLocation, setFoundLocation] = useState('')
  const [foundAt, setFoundAt] = useState(TODAY)
  const [storageLocation, setStorageLocation] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (profile?.outletId) setOutletId((prev) => prev || profile.outletId)
  }, [profile?.outletId])

  const canSubmit =
    outletId !== '' &&
    description.trim() !== '' &&
    foundLocation.trim() !== '' &&
    storageLocation.trim() !== '' &&
    foundAt !== '' &&
    photo !== null

  async function handleSubmit() {
    if (!canSubmit || !photo) return
    setSubmitting(true)
    try {
      const { itemId, itemNumber } = await lostFoundService.createLostFoundItem({
        itemDescription: description,
        category,
        valueTier,
        foundLocation,
        foundAt,
        storageLocation,
        outletId,
      })

      // Create-then-attach — same order as Security Patrol's photo upload
      // (the item needs a server-generated ID before files can reference it).
      await fileService.uploadFile({ file: photo, module: 'operations', resourceType: 'lostFoundItem', resourceId: itemId })

      toast.success(tx('{itemNumber} logged with a {category}-day retention hold.', { itemNumber, category: RETENTION_DAYS[category] }))
      navigate('/operations/lost-found')
    } catch {
      toast.error(tx('Failed to log item. Please try again.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold text-foreground">{tx('Log Found Item')}</h1>
        <p className="text-sm text-muted-foreground">
          {tx('Retention hold: {category} days for {category2}', { category: RETENTION_DAYS[category], category2: LOST_FOUND_CATEGORY_LABELS[category].toLowerCase() })}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Item Details')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lfDescription">{tx('Item Description *')}</Label>
            <Textarea
              id="lfDescription"
              className="min-h-[80px]"
              placeholder={tx('Color, brand, identifying marks…')}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lfCategory">{tx('Category *')}</Label>
              <Select id="lfCategory" value={category} onChange={(e) => setCategory(e.target.value as LostFoundCategory)}>
                {Object.entries(LOST_FOUND_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="lfValueTier">{tx('Estimated Value Tier *')}</Label>
              <Select id="lfValueTier" value={valueTier} onChange={(e) => setValueTier(e.target.value as LostFoundValueTier)}>
                {Object.entries(VALUE_TIER_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lfPhoto">{tx('Item Photo *')}</Label>
            <label
              htmlFor="lfPhoto"
              className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center transition-colors duration-150 hover:border-primary/50"
            >
              <Upload className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">
                {photo ? tx('{name} selected', { name: photo.name }) : (
                  <>
                    <span className="font-medium text-primary">{tx('Add item photo *')}</span>{' '}{tx('— mandatory before logging')}
                  </>
                )}
              </p>
              <input
                id="lfPhoto"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
              />
            </label>
            {/* `capture` opens the camera on mobile; desktop ignores it and shows the picker. */}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:border-primary/50">
              <Camera className="h-4 w-4" aria-hidden="true" />
              {tx('Take a photo')}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Found Context')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lfOutlet">{tx('Outlet *')}</Label>
            <Select id="lfOutlet" value={outletId} onChange={(e) => setOutletId(e.target.value)}>
              <option value="">{tx('Select an outlet…')}</option>
              {OUTLETS.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lfLocation">{tx('Found Location *')}</Label>
            <Input
              id="lfLocation"
              placeholder={tx('e.g. "Table 12", "Restroom"')}
              value={foundLocation}
              onChange={(e) => setFoundLocation(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lfFoundAt">{tx('Date Found *')}</Label>
            <Input id="lfFoundAt" type="date" value={foundAt} onChange={(e) => setFoundAt(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="lfStorage">{tx('Storage Location *')}</Label>
            <Input
              id="lfStorage"
              placeholder={tx("Front desk drawer, manager's safe…")}
              value={storageLocation}
              onChange={(e) => setStorageLocation(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={() => navigate('/operations/lost-found')} disabled={submitting}>
          {tx('Cancel')}
        </Button>
        <Button type="button" disabled={!canSubmit || submitting} onClick={handleSubmit}>
          {submitting ? <Spinner className="h-4 w-4" /> : tx('Log Item')}
        </Button>
      </div>
    </div>
  )
}
