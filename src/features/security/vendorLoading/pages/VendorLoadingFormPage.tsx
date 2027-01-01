import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, Card, CardContent, Input, Label, Select, Textarea } from '@/components/ui'
import { useAuth, useStampedPhotos, useToast } from '@/hooks'
import { tx, useLang } from '@/lib/i18n'
import type { SecurityVendor } from '@/types'
import { REPORT_OUTLETS, VENDOR_LABELS } from '../../shiftReports/securityShiftReportFormat'
import { VendorPhotoField } from '../components/VendorPhotoField'
import * as vendorLoadingService from '../vendorLoadingService'

const LIST_ROUTE = '/security/vendor-loading'
const VENDORS = Object.keys(VENDOR_LABELS) as SecurityVendor[]

/** vendor-loading-assist.md §3: one vendor's visit. Saved on arrival; vendor out can be added later. */
export function VendorLoadingFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()
  const photos = useStampedPhotos('security')
  // Fixed for the life of the page, so a retry reuses it instead of saving a second record.
  const loadingId = useRef(crypto.randomUUID())

  const [outletId, setOutletId] = useState(
    REPORT_OUTLETS.some((outlet) => outlet.id === profile?.outletId) ? (profile?.outletId ?? '') : '',
  )
  const [vendor, setVendor] = useState<SecurityVendor | ''>('')
  const [otherVendor, setOtherVendor] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const stamping = photos.stampingSlot !== null
  // The outlet and vendor are burned into each photo, so they can't change under them.
  const locked = photos.photos.length > 0 || stamping || submitting
  const hasPhoto = (slot: string) => photos.photos.some((photo) => photo.slot === slot)

  // Mirrors validateVendorLoading on the server.
  function firstProblem(): string | null {
    if (!outletId) return tx('Select an outlet.')
    if (!vendor) return tx('Select a vendor or supplier.')
    if (vendor === 'other' && !otherVendor.trim()) return tx('Write which vendor or supplier it was.')
    if (!hasPhoto('in')) return tx('Take a photo for vendor in.')
    return null
  }
  const problem = firstProblem()

  async function handleSubmit() {
    if (problem || !vendor || stamping || submitting) return
    setSubmitting(true)
    try {
      const fileIds = await photos.uploadAll('vendorLoading', loadingId.current)
      await vendorLoadingService.submitVendorLoading({
        loadingId: loadingId.current,
        outletId,
        vendor,
        otherVendor,
        vendorIn: { notes, photoFileIds: fileIds.in ?? [] },
        ...(fileIds.out && { vendorOut: { notes: '', photoFileIds: fileIds.out } }),
      })
      toast.success(fileIds.out ? tx('Report submitted.') : tx('Vendor in saved.'))
      navigate(LIST_ROUTE)
    } catch {
      toast.error(tx('This was not saved. Your photos and notes are still here, so please try again.'))
      setSubmitting(false)
    }
  }

  const photoField = { photos, outletId, vendor, otherVendor, disabled: submitting }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate(LIST_ROUTE)} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Vendor Loading Assist')}</h1>
          <p className="text-sm text-muted-foreground">
            {tx('The time, outlet, your name and position are stamped on every photo.')}
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="outlet">{tx('Outlet *')}</Label>
              <Select id="outlet" value={outletId} disabled={locked} onChange={(e) => setOutletId(e.target.value)}>
                <option value="">{tx('Select an outlet…')}</option>
                {REPORT_OUTLETS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="vendor">{tx('Vendor / supplier *')}</Label>
              <Select
                id="vendor"
                value={vendor}
                disabled={locked}
                onChange={(e) => setVendor(e.target.value as SecurityVendor | '')}
              >
                <option value="">{tx('Select a vendor…')}</option>
                {VENDORS.map((option) => (
                  <option key={option} value={option}>
                    {VENDOR_LABELS[option]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {vendor === 'other' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="other-vendor">{tx('Which vendor or supplier? *')}</Label>
              <Input
                id="other-vendor"
                value={otherVendor}
                maxLength={100}
                disabled={locked}
                onChange={(e) => setOtherVendor(e.target.value)}
              />
            </div>
          )}
          {photos.photos.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {tx('The photos are stamped with this outlet and vendor. Remove them to change either.')}
            </p>
          )}

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">{tx('Vendor in *')}</p>
            <VendorPhotoField step="in" {...photoField} />
          </div>
          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">{tx('Vendor out')}</p>
            <p className="text-xs text-muted-foreground">
              {tx('Vendor still loading? Save vendor in now, then open this record to add the photo and submit the report when they leave.')}
            </p>
            <VendorPhotoField step="out" {...photoField} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="notes">{tx('Notes')}</Label>
            <Textarea
              id="notes"
              className="min-h-20"
              value={notes}
              maxLength={1000}
              disabled={submitting}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 pb-8">
        {problem && <p className="text-right text-sm text-muted-foreground">{problem}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)} disabled={submitting}>
            {tx('Cancel')}
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={problem !== null || stamping} loading={submitting}>
            {hasPhoto('out') ? tx('Submit report') : tx('Save vendor in')}
          </Button>
        </div>
      </div>
    </div>
  )
}
