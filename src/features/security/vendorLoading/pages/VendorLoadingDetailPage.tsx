import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Label, Textarea } from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError, PermissionGuard, StoredPhoto } from '@/components/shared'
import { useLoadState, useStampedPhotos, useToast } from '@/hooks'
import { PERMISSIONS, ROLE_LABELS } from '@/constants'
import { outletName } from '@/features/security/securityFormat'
import { API_ERROR_CODE } from '@/constants/statuses'
import { ApiError } from '@/services/api'
import { tx, useLang } from '@/lib/i18n'
import { formatStampTime } from '@/utils'
import type { VendorLoading, VendorLoadingStep } from '@/types'
import { vendorName } from '../../shiftReports/securityShiftReportFormat'
import { VendorPhotoField } from '../components/VendorPhotoField'
import * as vendorLoadingService from '../vendorLoadingService'

const LIST_ROUTE = '/security/vendor-loading'

function StepCard({ title, step }: { title: string; step: VendorLoadingStep }) {
  useLang()
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          {step.photos.map((photo, index) => (
            <StoredPhoto
              key={photo.fileId}
              storagePath={photo.storagePath}
              alt={tx('{label}, photo {value}', { label: title, value: index + 1 })}
            />
          ))}
        </div>
        {step.notes && <p className="whitespace-pre-wrap break-words text-sm text-foreground">{step.notes}</p>}
        <p className="text-xs text-muted-foreground">
          {tx('Saved {time} by {name}', {
            time: formatStampTime(new Date(step.recordedAt)),
            name: step.recordedByName ?? tx('Unknown'),
          })}
          , {ROLE_LABELS[step.recordedByRoleId] ?? step.recordedByRoleId}
        </p>
      </CardContent>
    </Card>
  )
}

/** vendor-loading-assist.md §4: closes the record when the vendor leaves. */
function VendorOutForm({ loading }: { loading: VendorLoading }) {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const photos = useStampedPhotos('security')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const ready = photos.photos.length > 0 && photos.stampingSlot === null

  async function handleSave() {
    if (!ready || saving) return
    setSaving(true)
    try {
      const fileIds = await photos.uploadAll('vendorLoading', loading.id)
      await vendorLoadingService.recordVendorOut(loading.id, { notes, photoFileIds: fileIds.out ?? [] })
      toast.success(tx('Report submitted.'))
      navigate(LIST_ROUTE)
    } catch (error) {
      toast.error(
        error instanceof ApiError && error.code === API_ERROR_CODE.ALREADY_EXISTS
          ? error.message
          : tx('The report was not submitted. Your photos and notes are still here, so please try again.'),
      )
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tx('Vendor out')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <VendorPhotoField
          step="out"
          photos={photos}
          outletId={loading.outletId}
          vendor={loading.vendor}
          otherVendor={loading.otherVendor}
          disabled={saving}
        />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="notes-out">{tx('Notes')}</Label>
          <Textarea
            id="notes-out"
            className="min-h-20"
            value={notes}
            maxLength={1000}
            disabled={saving}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        <Button className="self-end" onClick={() => void handleSave()} disabled={!ready} loading={saving}>
          {tx('Submit report')}
        </Button>
      </CardContent>
    </Card>
  )
}

/** vendor-loading-assist.md §2: one vendor's visit, with the vendor out step while it is open. */
export function VendorLoadingDetailPage() {
  useLang()
  const { loadingId } = useParams<{ loadingId: string }>()
  const navigate = useNavigate()
  const [loading, setLoading] = useState<VendorLoading | null | undefined>(undefined)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!loadingId) return
    let cancelled = false
    vendorLoadingService.getVendorLoading(loadingId).then(
      (row) => {
        if (!cancelled) setLoading(row)
      },
      (error) => {
        if (!cancelled) fail(error)
      },
    )
    return () => {
      cancelled = true
    }
  }, [loadingId, attempt, fail])

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (loading === undefined) return <DetailSkeleton className="max-w-2xl" cards={2} />
  if (loading === null) {
    return <EmptyState title={tx('Vendor loading not found')} description={tx('It may have been removed, or the link is wrong.')} />
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-8">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate(LIST_ROUTE)} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <h1 className="min-w-0 break-words text-xl font-semibold text-foreground">
          {vendorName(loading)} &middot; {outletName(loading.outletId)}
        </h1>
      </div>

      <StepCard title={tx('Vendor in')} step={loading.vendorIn} />
      {loading.vendorOut ? (
        <StepCard title={tx('Vendor out')} step={loading.vendorOut} />
      ) : (
        <PermissionGuard
          permission={PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT}
          fallback={<p className="text-sm text-muted-foreground">{tx('Waiting for vendor out')}</p>}
        >
          <VendorOutForm loading={loading} />
        </PermissionGuard>
      )}
    </div>
  )
}
