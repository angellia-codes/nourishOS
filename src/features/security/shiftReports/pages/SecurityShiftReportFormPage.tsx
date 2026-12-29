import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus } from 'lucide-react'
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label, Select } from '@/components/ui'
import { useAuth, useStampedPhotos, useToast } from '@/hooks'
import { outletName } from '@/features/security/securityFormat'
import { EXTINGUISHER_TYPE_LABELS } from '@/features/security/fireExtinguishers/fireExtinguisherFormat'
import { tx, useLang } from '@/lib/i18n'
import type { ExtinguisherType, SecurityArea, SecurityShift, SecurityVendor } from '@/types'
import { ReportEntry } from '../components/ReportEntry'
import { ReportSectionFields } from '../components/ReportSectionFields'
import * as reportService from '../securityShiftReportService'
import { AREA_LABELS, REPORT_OUTLETS, SHIFT_LABELS, VENDOR_LABELS, vendorName } from '../securityShiftReportFormat'

const LIST_ROUTE = '/security/shift-reports'
const EMPLOYEE_SLOT = 'employee-check'

const AREAS = Object.keys(AREA_LABELS) as SecurityArea[]
const VENDORS = Object.keys(VENDOR_LABELS) as SecurityVendor[]
const EXTINGUISHER_TYPES = Object.keys(EXTINGUISHER_TYPE_LABELS) as ExtinguisherType[]
const SHIFTS = Object.keys(SHIFT_LABELS) as SecurityShift[]

/** `slot` keys the row's photos, so it stays the same when other rows are removed. */
interface AreaRow {
  slot: string
  area: SecurityArea | ''
  notes: string
}

interface VendorRow {
  slot: string
  vendor: SecurityVendor | ''
  otherVendor: string
  notes: string
}

interface ExtinguisherRow {
  slot: string
  extinguisherType: ExtinguisherType | ''
  notes: string
}

/** Mirrors MAX_ENTRIES in functions/src/security/shiftReports/helpers.ts. */
const MAX_ENTRIES = 10

/** security-shift-report.md §3: the guard's report for one shift. Built for a phone, camera only. */
export function SecurityShiftReportFormPage() {
  useLang()
  const navigate = useNavigate()
  const toast = useToast()
  const { profile } = useAuth()
  const photos = useStampedPhotos('security')

  // Fixed for the life of the page, so a retry reuses it instead of filing a second report.
  const reportId = useRef(crypto.randomUUID())
  const nextSlot = useRef(1)

  const [outletId, setOutletId] = useState(
    REPORT_OUTLETS.some((outlet) => outlet.id === profile?.outletId) ? (profile?.outletId ?? '') : '',
  )
  const [shift, setShift] = useState<SecurityShift | ''>('')
  const [areas, setAreas] = useState<AreaRow[]>([{ slot: 'area-0', area: '', notes: '' }])
  const [vendors, setVendors] = useState<VendorRow[]>([{ slot: 'vendor-0', vendor: '', otherVendor: '', notes: '' }])
  const [extinguishers, setExtinguishers] = useState<ExtinguisherRow[]>([
    { slot: 'extinguisher-0', extinguisherType: '', notes: '' },
  ])
  const [employeeNotes, setEmployeeNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const stamping = photos.stampingSlot !== null
  const outlet = outletName(outletId)
  // The outlet's name is burned into each photo, so it can't change under them.
  const outletLocked = photos.photos.length > 0 || stamping

  const hasPhotos = (slot: string) => photos.photos.some((photo) => photo.slot === slot)
  // The same goes for a row's area or vendor.
  const rowLocked = (slot: string) => hasPhotos(slot) || photos.stampingSlot === slot
  const isEmpty = (row: { slot: string; notes: string }) => !row.notes.trim() && !hasPhotos(row.slot)

  function patchArea(slot: string, patch: Partial<AreaRow>) {
    setAreas((prev) => prev.map((row) => (row.slot === slot ? { ...row, ...patch } : row)))
  }

  function patchVendor(slot: string, patch: Partial<VendorRow>) {
    setVendors((prev) => prev.map((row) => (row.slot === slot ? { ...row, ...patch } : row)))
  }

  function patchExtinguisher(slot: string, patch: Partial<ExtinguisherRow>) {
    setExtinguishers((prev) => prev.map((row) => (row.slot === slot ? { ...row, ...patch } : row)))
  }

  function addArea() {
    const slot = `area-${nextSlot.current++}`
    setAreas((prev) => [...prev, { slot, area: '', notes: '' }])
  }

  function addVendor() {
    const slot = `vendor-${nextSlot.current++}`
    setVendors((prev) => [...prev, { slot, vendor: '', otherVendor: '', notes: '' }])
  }

  function addExtinguisher() {
    const slot = `extinguisher-${nextSlot.current++}`
    setExtinguishers((prev) => [...prev, { slot, extinguisherType: '', notes: '' }])
  }

  function removeArea(slot: string) {
    photos.clear(slot)
    setAreas((prev) => prev.filter((row) => row.slot !== slot))
  }

  function removeVendor(slot: string) {
    photos.clear(slot)
    setVendors((prev) => prev.filter((row) => row.slot !== slot))
  }

  function removeExtinguisher(slot: string) {
    photos.clear(slot)
    setExtinguishers((prev) => prev.filter((row) => row.slot !== slot))
  }

  // A row nobody touched is left out rather than blocking the report.
  const filledAreas = areas.filter((row) => row.area || !isEmpty(row))
  const filledVendors = vendors.filter((row) => row.vendor || !isEmpty(row))
  const filledExtinguishers = extinguishers.filter((row) => row.extinguisherType || !isEmpty(row))

  // Mirrors validateReportFields on the server; says what is missing instead of only disabling the button.
  function firstProblem(): string | null {
    if (!outletId) return tx('Select an outlet.')
    if (!shift) return tx('Select a shift.')
    if (filledAreas.length === 0) return tx('Report on at least one area.')
    if (filledAreas.some((row) => !row.area)) return tx('Select which area each entry is about.')
    const emptyArea = filledAreas.find(isEmpty)
    if (emptyArea?.area) return tx('Add a photo or a note for {area}.', { area: AREA_LABELS[emptyArea.area] })
    if (filledVendors.some((row) => !row.vendor)) return tx('Select which vendor or supplier each entry is about.')
    if (filledVendors.some((row) => row.vendor === 'other' && !row.otherVendor.trim())) {
      return tx('Write which vendor or supplier it was.')
    }
    const emptyVendor = filledVendors.find(isEmpty)
    if (emptyVendor?.vendor) {
      return tx('Add a photo or a note for {value}.', { value: vendorName({ vendor: emptyVendor.vendor, otherVendor: emptyVendor.otherVendor }) })
    }
    if (filledExtinguishers.some((row) => !row.extinguisherType)) return tx('Select the type of each fire extinguisher.')
    const emptyExtinguisher = filledExtinguishers.find(isEmpty)
    if (emptyExtinguisher?.extinguisherType) {
      return tx('Add a photo or a note for the {extinguisherType} fire extinguisher.', { extinguisherType: EXTINGUISHER_TYPE_LABELS[emptyExtinguisher.extinguisherType] })
    }
    if (isEmpty({ slot: EMPLOYEE_SLOT, notes: employeeNotes })) return tx('Add a photo or a note for the employee check.')
    return null
  }
  const problem = firstProblem()

  async function handleSubmit() {
    if (problem || !shift || stamping || submitting) return
    setSubmitting(true)
    try {
      const fileIds = await photos.uploadAll('securityShiftReport', reportId.current)
      await reportService.submitSecurityShiftReport({
        reportId: reportId.current,
        outletId,
        shift,
        areas: filledAreas.map((row) => ({
          area: row.area as SecurityArea,
          notes: row.notes,
          photoFileIds: fileIds[row.slot] ?? [],
        })),
        vendorVisits: filledVendors.map((row) => ({
          vendor: row.vendor as SecurityVendor,
          otherVendor: row.otherVendor,
          notes: row.notes,
          photoFileIds: fileIds[row.slot] ?? [],
        })),
        fireExtinguishers: filledExtinguishers.map((row) => ({
          extinguisherType: row.extinguisherType as ExtinguisherType,
          notes: row.notes,
          photoFileIds: fileIds[row.slot] ?? [],
        })),
        employeeCheck: { notes: employeeNotes, photoFileIds: fileIds[EMPLOYEE_SLOT] ?? [] },
      })
      toast.success(tx('Shift report submitted.'))
      navigate(LIST_ROUTE)
    } catch {
      toast.error(tx('The report was not submitted. Your photos and notes are still here, so please try again.'))
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate(LIST_ROUTE)} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('New shift report')}</h1>
          <p className="text-sm text-muted-foreground">
            {tx('The time, outlet, your name and position are stamped on every photo.')}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Report information')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="outlet">{tx('Outlet *')}</Label>
              <Select
                id="outlet"
                value={outletId}
                disabled={outletLocked || submitting}
                onChange={(e) => setOutletId(e.target.value)}
              >
                <option value="">{tx('Select an outlet…')}</option>
                {REPORT_OUTLETS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="shift">{tx('Shift *')}</Label>
              <Select
                id="shift"
                value={shift}
                disabled={submitting}
                onChange={(e) => setShift(e.target.value as SecurityShift | '')}
              >
                <option value="">{tx('Select a shift…')}</option>
                {SHIFTS.map((option) => (
                  <option key={option} value={option}>
                    {SHIFT_LABELS[option]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {outletLocked && (
            <p className="text-xs text-muted-foreground">
              {tx('The photos are stamped with this outlet. Remove them to change it.')}
            </p>
          )}
          {!outletId && <p className="text-xs text-muted-foreground">{tx('Select an outlet to turn on the camera.')}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Area situation *')}</CardTitle>
          <CardDescription>{tx('Add each area you checked, with a photo or a note.')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {areas.map((row) => (
            <ReportEntry
              key={row.slot}
              slot={row.slot}
              label={tx('Area')}
              placeholder={tx('Select an area…')}
              value={row.area}
              options={AREAS.filter((area) => area === row.area || !areas.some((other) => other.area === area))}
              optionLabels={AREA_LABELS}
              onChange={(area) => patchArea(row.slot, { area })}
              locked={rowLocked(row.slot) || submitting}
              onRemove={areas.length > 1 ? () => removeArea(row.slot) : undefined}
              removeDisabled={stamping || submitting}
            >
              <ReportSectionFields
                photos={photos}
                slot={row.slot}
                label={row.area ? AREA_LABELS[row.area] : tx('Area')}
                outlet={outlet}
                notes={row.notes}
                onNotesChange={(notes) => patchArea(row.slot, { notes })}
                cameraDisabled={!outletId || !row.area}
                disabled={submitting}
              />
            </ReportEntry>
          ))}
          {areas.length < AREAS.length && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              disabled={submitting}
              onClick={addArea}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tx('Add another area')}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Vendor / supplier assist')}</CardTitle>
          <CardDescription>{tx('Leave this empty if no vendor came during your shift.')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {vendors.map((row) => (
            <ReportEntry
              key={row.slot}
              slot={row.slot}
              label={tx('Vendor / supplier')}
              placeholder={tx('Select a vendor…')}
              value={row.vendor}
              options={VENDORS}
              optionLabels={VENDOR_LABELS}
              onChange={(vendor) => patchVendor(row.slot, { vendor })}
              locked={rowLocked(row.slot) || submitting}
              onRemove={vendors.length > 1 ? () => removeVendor(row.slot) : undefined}
              removeDisabled={stamping || submitting}
            >
              {row.vendor === 'other' && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${row.slot}-other`}>{tx('Which vendor or supplier? *')}</Label>
                  <Input
                    id={`${row.slot}-other`}
                    value={row.otherVendor}
                    maxLength={100}
                    disabled={rowLocked(row.slot) || submitting}
                    onChange={(e) => patchVendor(row.slot, { otherVendor: e.target.value })}
                  />
                </div>
              )}
              <ReportSectionFields
                photos={photos}
                slot={row.slot}
                label={row.vendor ? tx('Vendor: {value}', { value: vendorName({ vendor: row.vendor, otherVendor: row.otherVendor }) }) : tx('Vendor')}
                outlet={outlet}
                notes={row.notes}
                onNotesChange={(notes) => patchVendor(row.slot, { notes })}
                cameraDisabled={!outletId || !row.vendor || (row.vendor === 'other' && !row.otherVendor.trim())}
                disabled={submitting}
              />
            </ReportEntry>
          ))}
          {vendors.length < MAX_ENTRIES && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              disabled={submitting}
              onClick={addVendor}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tx('Add another vendor')}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Fire extinguisher condition')}</CardTitle>
          <CardDescription>{tx('Add each extinguisher you checked, by type.')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {extinguishers.map((row) => (
            <ReportEntry
              key={row.slot}
              slot={row.slot}
              label={tx('Type')}
              placeholder={tx('Select a type…')}
              value={row.extinguisherType}
              options={EXTINGUISHER_TYPES}
              optionLabels={EXTINGUISHER_TYPE_LABELS}
              onChange={(extinguisherType) => patchExtinguisher(row.slot, { extinguisherType })}
              locked={rowLocked(row.slot) || submitting}
              onRemove={extinguishers.length > 1 ? () => removeExtinguisher(row.slot) : undefined}
              removeDisabled={stamping || submitting}
            >
              <ReportSectionFields
                photos={photos}
                slot={row.slot}
                label={
                  row.extinguisherType
                    ? tx('Fire extinguisher: {extinguisherType}', { extinguisherType: EXTINGUISHER_TYPE_LABELS[row.extinguisherType] })
                    : tx('Fire extinguisher')
                }
                outlet={outlet}
                notes={row.notes}
                onNotesChange={(notes) => patchExtinguisher(row.slot, { notes })}
                cameraDisabled={!outletId || !row.extinguisherType}
                disabled={submitting}
              />
            </ReportEntry>
          ))}
          {extinguishers.length < MAX_ENTRIES && (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              disabled={submitting}
              onClick={addExtinguisher}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {tx('Add another extinguisher')}
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Employee check *')}</CardTitle>
          <CardDescription>{tx('Add a photo or a note.')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ReportSectionFields
            photos={photos}
            slot={EMPLOYEE_SLOT}
            label={tx('Employee check')}
            outlet={outlet}
            notes={employeeNotes}
            onNotesChange={setEmployeeNotes}
            cameraDisabled={!outletId}
            disabled={submitting}
          />
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2 pb-8">
        {problem && <p className="text-right text-sm text-muted-foreground">{problem}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => navigate(LIST_ROUTE)} disabled={submitting}>
            {tx('Cancel')}
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={problem !== null || stamping} loading={submitting}>
            {tx('Submit report')}
          </Button>
        </div>
      </div>
    </div>
  )
}
