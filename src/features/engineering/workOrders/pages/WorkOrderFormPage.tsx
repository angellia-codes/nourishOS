import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, CardContent, Input, Label, Select, Spinner, Textarea } from '@/components/ui'
import { StampedPhotoField } from '@/components/shared'
import { useAuth, useStampedPhotos, useToast } from '@/hooks'
import { DEPARTMENTS, OUTLETS, OUTLET_DEPARTMENTS } from '@/constants/organization'
import { inEnglish, tx, useLang } from '@/lib/i18n'
import * as workOrderService from '../workOrderService'
import { WORK_ORDER_PHOTO_BEFORE, WORK_ORDER_PRIORITY_LABELS, WORK_ORDER_TYPE_LABELS } from '../workOrderFormat'
import type { Priority } from '@/constants/statuses'
import type { WorkOrderType } from '@/types'

const LIST_ROUTE = '/engineering/work-orders'

/** Manual creation — incident-triggered work orders are created server-side by createWorkOrderInternal instead. */
export function WorkOrderFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()

  const photos = useStampedPhotos('operations')
  // The outlet's name is burned into each photo, so it can't change under them.
  const outletLocked = photos.photos.length > 0 || photos.stampingSlot !== null

  const [type, setType] = useState<WorkOrderType | ''>('')
  const [description, setDescription] = useState('')
  const [location, setLocation] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [outletId, setOutletId] = useState(profile?.outletId ?? '')
  const [departmentId, setDepartmentId] = useState(profile?.departmentId ?? '')
  const [submitting, setSubmitting] = useState(false)

  // Departments narrow to the chosen outlet — OUTLETS_DEPARTMENTS.md §2, and
  // the same pairing createWorkOrder re-checks server-side.
  const departmentOptions = useMemo(() => {
    const allowed = OUTLET_DEPARTMENTS[outletId] ?? []
    return DEPARTMENTS.filter((d) => allowed.includes(d.id))
  }, [outletId])

  const canSubmit =
    type !== '' &&
    description.trim() !== '' &&
    location.trim() !== '' &&
    outletId !== '' &&
    departmentId !== '' &&
    photos.stampingSlot === null

  function handleOutletChange(nextOutletId: string) {
    setOutletId(nextOutletId)
    if (!OUTLET_DEPARTMENTS[nextOutletId]?.includes(departmentId)) {
      setDepartmentId('')
    }
  }

  async function handleSubmit() {
    if (!canSubmit) return
    setSubmitting(true)
    let workOrderId: string
    try {
      ;({ workOrderId } = await workOrderService.createWorkOrder({
        // Stored in English whichever language the form was filled in; shown through txServer.
        title: inEnglish(WORK_ORDER_TYPE_LABELS)[type],
        type,
        description: description.trim(),
        location: location.trim(),
        priority,
        outletId,
        departmentId,
      }))
    } catch {
      toast.error(tx('Failed to create work order. Please try again.'))
      setSubmitting(false)
      return
    }
    // Photos upload after the create resolves, because a file needs the new
    // id to attach to. The detail page takes photos too, so a failed upload is
    // redone there.
    try {
      await photos.uploadAll(WORK_ORDER_PHOTO_BEFORE, workOrderId)
      toast.success(tx('Work order created.'))
    } catch {
      toast.warning(tx('Work order created, but a photo did not upload. Please add it again here.'))
    }
    navigate(`${LIST_ROUTE}/${workOrderId}`)
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4">
      <h1 className="text-xl font-semibold text-foreground">{tx('New Work Order')}</h1>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wo-type">{tx('Type *')}</Label>
            <Select id="wo-type" value={type} onChange={(e) => setType(e.target.value as WorkOrderType | '')}>
              <option value="">{tx('Select a type…')}</option>
              {Object.entries(WORK_ORDER_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wo-description">{tx('Description *')}</Label>
            <Textarea id="wo-description" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wo-outlet">{tx('Outlet *')}</Label>
            <Select
              id="wo-outlet"
              value={outletId}
              disabled={outletLocked}
              onChange={(e) => handleOutletChange(e.target.value)}
            >
              <option value="">{tx('Select an outlet…')}</option>
              {OUTLETS.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
            {outletLocked && (
              <p className="text-xs text-muted-foreground">
                {tx('The photos are stamped with this outlet. Remove them to change it.')}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wo-department">{tx('Department *')}</Label>
            <Select
              id="wo-department"
              value={departmentId}
              disabled={!outletId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="">{outletId ? tx('Select a department…') : tx('Pick an outlet first')}</option>
              {departmentOptions.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wo-location">{tx('Location *')}</Label>
            <Input
              id="wo-location"
              value={location}
              placeholder={tx('e.g. Main kitchen, beside the walk-in chiller')}
              onChange={(e) => setLocation(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="wo-priority">{tx('Priority')}</Label>
            <Select id="wo-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {Object.entries(WORK_ORDER_PRIORITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-foreground">{tx('Photos')}</p>
            <p className="text-xs text-muted-foreground">
              {outletId
                ? tx('Condition on arrival. Outlet, date and time, your name and position are stamped on each photo.')
                : tx('Select an outlet first.')}
            </p>
            <StampedPhotoField
              photos={photos}
              slot={WORK_ORDER_PHOTO_BEFORE}
              label={tx('Condition on arrival')}
              stampLines={[OUTLETS.find((outlet) => outlet.id === outletId)?.name ?? outletId]}
              max={5}
              allowFiles
              disabled={!outletId || submitting}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => navigate(LIST_ROUTE)}>
              {tx('Cancel')}
            </Button>
            <Button type="button" disabled={!canSubmit || submitting} onClick={handleSubmit}>
              {submitting ? <Spinner className="h-4 w-4" /> : tx('Create')}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
