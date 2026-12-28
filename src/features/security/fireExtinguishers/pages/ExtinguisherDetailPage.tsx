import { useEffect, useState } from 'react'
import { useLang } from '@/lib/i18n'
import { useNavigate, useParams } from 'react-router-dom'
import { Pencil } from 'lucide-react'
import { Button, Card, CardContent, StatusPill } from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError, PermissionGuard } from '@/components/shared'
import { useLoadState, useToast } from '@/hooks'
import { PERMISSIONS } from '@/constants'
import { outletName } from '@/features/security/securityFormat'
import { useStampedPhotos } from '@/features/security/useStampedPhotos'
import { RecordPhotos } from '@/features/security/components/RecordPhotos'
import { StampedPhotoField } from '@/features/security/components/StampedPhotoField'
import { formatDate } from '@/utils'
import * as aparService from '../fireExtinguisherService'
import {
  EXTINGUISHER_STATUS_ICON,
  EXTINGUISHER_STATUS_LABELS,
  EXTINGUISHER_STATUS_TONE,
  ITEM_RESULT_SYMBOL,
  OVERALL_RESULT_LABELS,
  OVERALL_RESULT_TONE,
  APAR_CHECKLIST_ITEMS,
  formatPeriodMonth,
  formatUnitSpec,
} from '../fireExtinguisherFormat'
import type { FireExtinguisher, FireExtinguisherInspection } from '@/types'

const LABEL_BY_KEY = new Map(APAR_CHECKLIST_ITEMS.map((item) => [item.key, item]))

/**
 * §9.2 — one view that answers "what has happened to this cylinder", which is
 * the question a regulatory audit asks. Self-resolved failures still read as
 * failures here (§4.6): the record shows what went wrong, not only that it
 * ended up fine.
 */
export function ExtinguisherDetailPage() {
  const lang = useLang()
  const { extinguisherId } = useParams<{ extinguisherId: string }>()
  const navigate = useNavigate()
  const toast = useToast()
  const [unit, setUnit] = useState<FireExtinguisher | null | undefined>(undefined)
  const [inspections, setInspections] = useState<FireExtinguisherInspection[]>([])
  const { failure, attempt, fail, retry } = useLoadState()

  const photos = useStampedPhotos()
  const [savingPhotos, setSavingPhotos] = useState(false)

  useEffect(() => {
    if (!extinguisherId) return
    let active = true
    void Promise.all([
      aparService.getFireExtinguisher(extinguisherId),
      aparService.getInspectionsForUnit(extinguisherId),
    ])
      .then(([loadedUnit, history]) => {
        if (!active) return
        setUnit(loadedUnit)
        setInspections(history)
      })
      .catch((error) => {
        if (active) fail(error)
      })
    return () => {
      active = false
    }
  }, [extinguisherId, attempt, fail])

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (unit === undefined) return <DetailSkeleton className="max-w-2xl" />
  if (!unit) {
    return <EmptyState title="Extinguisher not found" description="It may have been removed from the register." />
  }

  const unitId = unit.id

  async function handleSavePhotos() {
    setSavingPhotos(true)
    try {
      await photos.uploadAll('fireExtinguisher', unitId)
      photos.clear()
      toast.success('Photo saved.')
    } catch {
      toast.error('A photo did not upload. Check the connection and save again.')
    } finally {
      setSavingPhotos(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-mono text-xl font-semibold text-foreground">{unit.assetCode}</h1>
          <p className="text-sm text-muted-foreground">
            {unit.locationLabel} &middot; {outletName(unit.outletId)}
          </p>
        </div>
        <PermissionGuard permission={PERMISSIONS.APAR_MANAGE}>
          <Button variant="secondary" onClick={() => navigate(`/security/fire-extinguishers/${unitId}/edit`)}>
            <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
        </PermissionGuard>
      </div>

      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          <Field label="Status">
            <StatusPill
              tone={EXTINGUISHER_STATUS_TONE[unit.status]}
              icon={EXTINGUISHER_STATUS_ICON[unit.status]}
              label={EXTINGUISHER_STATUS_LABELS[unit.status]}
            />
          </Field>
          <Field label="Specification">{formatUnitSpec(unit)}</Field>
          <Field label="Serial number">{unit.serialNumber ?? '—'}</Field>
          <Field label="Installed">{formatDate(unit.installedAt)}</Field>
          <Field label="Expires">{formatDate(unit.expiryDate)}</Field>
          <Field label="Last refilled">{unit.lastRefillDate ? formatDate(unit.lastRefillDate) : '—'}</Field>
          <Field label="Next hydrostatic test">
            {unit.nextHydrostaticTestDate ? formatDate(unit.nextHydrostaticTestDate) : '—'}
          </Field>
          <Field label="Next inspection due">{formatDate(unit.nextInspectionDue)}</Field>
          {unit.retiredReason && <Field label="Retired because">{unit.retiredReason}</Field>}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4">
          <h2 className="text-sm font-medium text-foreground">Photo of the extinguisher</h2>
          <p className="text-xs text-muted-foreground">So a guard can find the cylinder without hunting for it.</p>
          <PermissionGuard
            permission={PERMISSIONS.APAR_MANAGE}
            fallback={<RecordPhotos resourceType="fireExtinguisher" resourceId={unitId} label={unit.assetCode} />}
          >
            <RecordPhotos resourceType="fireExtinguisher" resourceId={unitId} label={unit.assetCode} canRemove />
            <StampedPhotoField
              photos={photos}
              slot="extinguisher"
              label={unit.assetCode}
              stampLines={[outletName(unit.outletId), unit.assetCode]}
              disabled={savingPhotos}
            />
            {photos.photos.length > 0 && (
              <Button
                className="self-start"
                loading={savingPhotos}
                disabled={photos.stampingSlot !== null}
                onClick={() => void handleSavePhotos()}
              >
                {photos.photos.length === 1 ? 'Save photo' : 'Save photos'}
              </Button>
            )}
          </PermissionGuard>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-foreground">Inspection history</h2>
        {inspections.length === 0 ? (
          <EmptyState title="No inspections recorded" description="Rounds are generated on the 1st of each month." />
        ) : (
          inspections.map((inspection) => (
            <Card key={inspection.id}>
              <CardContent className="flex flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-foreground">{formatPeriodMonth(inspection.periodMonth)}</p>
                  <StatusPill
                    tone={OVERALL_RESULT_TONE[inspection.overallResult]}
                    icon={EXTINGUISHER_STATUS_ICON[inspection.overallResult === 'pass' ? 'active' : 'needsService']}
                    label={OVERALL_RESULT_LABELS[inspection.overallResult]}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  {inspection.inspectedByName ?? 'Unknown inspector'} &middot; {formatDate(inspection.inspectedAt)}
                </p>

                <ul className="flex flex-col gap-1">
                  {inspection.items.map((item) => (
                    <li key={item.key} className="text-sm">
                      <span className="font-mono text-xs text-muted-foreground">{ITEM_RESULT_SYMBOL[item.result]}</span>{' '}
                      <span className={item.result === 'fail' ? 'text-status-rejected-foreground' : 'text-foreground'}>
                        {LABEL_BY_KEY.get(item.key)?.[lang] ?? item.key}
                      </span>
                      {item.note && <span className="text-muted-foreground"> — {item.note}</span>}
                      {item.resolution === 'resolvedOnSpot' && (
                        <span className="text-muted-foreground"> (resolved on the spot)</span>
                      )}
                    </li>
                  ))}
                </ul>

                <RecordPhotos
                  resourceType="fireExtinguisherInspection"
                  resourceId={inspection.id}
                  label={`${formatPeriodMonth(inspection.periodMonth)} inspection`}
                />
                {inspection.remarks && <p className="text-sm text-muted-foreground">{inspection.remarks}</p>}
                {inspection.workOrderId && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="self-start"
                    onClick={() => navigate(`/engineering/work-orders/${inspection.workOrderId}`)}
                  >
                    View work order
                  </Button>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="text-sm text-foreground">{children}</div>
    </div>
  )
}
