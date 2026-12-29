import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, Spinner, Textarea } from '@/components/ui'
import { EmptyState } from '@/components/shared'
import { useAuth, useToast } from '@/hooks'
import { OUTLETS, ROLE_LABELS, checklistItemsFor } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { formatStampTime, stampImage } from '@/utils'
import * as shiftReportService from '../shiftReportService'
import { BLANK_ITEM_DRAFT, ChecklistItemField, type ChecklistItemDraft } from '../components/ChecklistItemField'
import {
  REPORT_TYPE_LABELS,
  UNAVAILABLE_CATEGORY_LABELS,
  flaggedIssues,
  formatReportDate,
  outletName,
  todayWita,
} from '../shiftReportFormat'
import type {
  DeptStaffing,
  LimitedItem,
  ShiftReport,
  ShiftReportIssue,
  ShiftReportType,
  UnavailableCategory,
} from '@/types'

function newId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

const BLANK_ISSUE: ShiftReportIssue = { present: false, details: '' }
const BLANK_STAFFING: DeptStaffing = { pic: '', regularStaff: 0, dailyWorker: 0, midShift: 0 }

type UnavailableRow = { id: string; category: UnavailableCategory; product: string; reason: string; actionRequired: string }
type LimitedRow = { id: string } & LimitedItem

/** §4/§5/§6's "- [ ] None / - [ ] Yes — Details:" pairs. Nine of these on the form. */
function IssueField({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: ShiftReportIssue
  onChange: (next: ShiftReportIssue) => void
}) {
  useLang()
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="checkbox"
          className="h-5 w-5 shrink-0 rounded-sm border border-border accent-primary"
          checked={value.present}
          onChange={(e) => onChange({ present: e.target.checked, details: e.target.checked ? value.details : '' })}
        />
        <Label htmlFor={id}>{label}</Label>
      </div>
      {value.present && (
        <Textarea
          aria-label={tx('{label} details', { label })}
          placeholder={tx('Details…')}
          value={value.details}
          onChange={(e) => onChange({ present: true, details: e.target.value })}
        />
      )}
    </div>
  )
}

/** §5 — one block per department. Mid-shift is asked for on the closing report only. */
function StaffingBlock({
  title,
  idPrefix,
  value,
  showMidShift,
  onChange,
  children,
}: {
  title: string
  idPrefix: string
  value: DeptStaffing
  showMidShift: boolean
  onChange: (next: DeptStaffing) => void
  /** The position counted inside this department: Cashier on Floor, Steward on Kitchen. */
  children?: ReactNode
}) {
  useLang()
  const numberField = (key: 'regularStaff' | 'dailyWorker' | 'midShift', label: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${idPrefix}-${key}`}>{label}</Label>
      <Input
        id={`${idPrefix}-${key}`}
        type="number"
        min={0}
        value={value[key] === 0 ? '' : String(value[key])}
        onChange={(e) => onChange({ ...value, [key]: Number(e.target.value) || 0 })}
      />
    </div>
  )

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-3">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-pic`}>PIC / IC</Label>
          <Input id={`${idPrefix}-pic`} value={value.pic} onChange={(e) => onChange({ ...value, pic: e.target.value })} />
        </div>
        {numberField('regularStaff', tx('Regular staff'))}
        {numberField('dailyWorker', tx('Daily worker'))}
        {showMidShift && numberField('midShift', tx('Mid shift'))}
        {children}
      </div>
    </div>
  )
}

/**
 * opening_closing_shift_report_template.md — one component serves both report
 * types off the `:type` route param, the same precedent the retired
 * ChecklistPage set. §7's checklist is a section of this form now, so the
 * standalone Opening/Closing Checklist pages are gone.
 */
export function ShiftReportFormPage() {
  useLang()
  const { type } = useParams<{ type: ShiftReportType }>()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const toast = useToast()

  const isClosing = type === 'closing'
  const date = todayWita()

  const [outletId, setOutletId] = useState('')
  const [shift, setShift] = useState('')

  const [foodPromo, setFoodPromo] = useState('')
  const [beveragePromo, setBeveragePromo] = useState('')
  const [specialMenu, setSpecialMenu] = useState('')

  const [unavailableRows, setUnavailableRows] = useState<UnavailableRow[]>([])
  const [limitedRows, setLimitedRows] = useState<LimitedRow[]>([])

  const [reviewRating, setReviewRating] = useState('')
  const [reviewCount, setReviewCount] = useState('')
  const [reviewKeyFeedback, setReviewKeyFeedback] = useState('')

  const [managerIc, setManagerIc] = useState('')
  const [supervisorIc, setSupervisorIc] = useState('')
  const [staffing, setStaffing] = useState<Record<'floor' | 'bar' | 'kitchen', DeptStaffing>>({
    floor: BLANK_STAFFING,
    bar: BLANK_STAFFING,
    kitchen: BLANK_STAFFING,
  })
  const [steward, setSteward] = useState('')
  const [cashier, setCashier] = useState('')
  const [otherPositions, setOtherPositions] = useState('')

  // The nine §4/§5/§6 checkbox+details pairs share one record rather than
  // eighteen useState calls — same shape the server stores.
  const [issues, setIssues] = useState<Record<string, ShiftReportIssue>>({})
  const issueOf = (key: string) => issues[key] ?? BLANK_ISSUE
  const setIssue = (key: string) => (next: ShiftReportIssue) => setIssues((prev) => ({ ...prev, [key]: next }))

  const [otherNotes, setOtherNotes] = useState('')
  const [checklist, setChecklist] = useState<Record<string, boolean>>({})
  const [itemDrafts, setItemDrafts] = useState<Record<string, ChecklistItemDraft>>({})
  const [stampingItemId, setStampingItemId] = useState<string | null>(null)
  // Photo id -> uploaded file id, so retrying a failed submit doesn't upload the same photo twice.
  const uploadedPhotos = useRef(new Map<string, string>())
  const previewUrls = useRef(new Set<string>())
  const [priorities, setPriorities] = useState<string[]>(['', '', ''])
  const [followUpRequired, setFollowUpRequired] = useState('')
  const [picAcknowledgement, setPicAcknowledgement] = useState('')

  const [openingReport, setOpeningReport] = useState<ShiftReport | null | undefined>(undefined)
  const [submitting, setSubmitting] = useState(false)

  const checklistItems = useMemo(() => checklistItemsFor(isClosing ? 'closing' : 'opening'), [isClosing])

  useEffect(() => {
    if (profile?.outletId) setOutletId((prev) => prev || profile.outletId!)
  }, [profile?.outletId])

  useEffect(() => {
    const urls = previewUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  // §8 carry-forward: the closing report shows what the morning's opening
  // report left open, read-only, so nothing gets dropped between shifts.
  useEffect(() => {
    if (!isClosing || !outletId) {
      setOpeningReport(null)
      return
    }
    let cancelled = false
    shiftReportService.getShiftReport(outletId, date, 'opening').then((report) => {
      if (!cancelled) setOpeningReport(report)
    })
    return () => {
      cancelled = true
    }
  }, [isClosing, outletId, date])

  if (type !== 'opening' && type !== 'closing') {
    return <EmptyState title={tx('Unknown report type')} description={tx('Open a shift report from the Shift Reports page.')} />
  }

  const canSubmit = outletId !== '' && shift.trim() !== '' && !submitting && stampingItemId === null
  // The outlet's name is burned into each photo, so it can't change under them.
  const hasPhotos = Object.values(itemDrafts).some((draft) => draft.photos.length > 0)

  function updateItemDraft(itemId: string, update: (draft: ChecklistItemDraft) => ChecklistItemDraft) {
    setItemDrafts((prev) => ({ ...prev, [itemId]: update(prev[itemId] ?? BLANK_ITEM_DRAFT) }))
  }

  async function handlePhotoTaken(itemId: string, photo: File) {
    if (!profile || !outletId) return
    const takenAt = new Date()
    setStampingItemId(itemId)
    try {
      const stamped = await stampImage(photo, {
        lines: [
          outletName(outletId),
          formatStampTime(takenAt),
          `${profile.displayName} · ${ROLE_LABELS[profile.roleId] ?? profile.roleId}`,
        ],
        maxDimension: 1600,
      })
      const file = new File([stamped], `${itemId}-${takenAt.getTime()}.jpg`, { type: 'image/jpeg' })
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      updateItemDraft(itemId, (draft) => ({
        ...draft,
        photos: [...draft.photos, { id: newId('photo'), file, previewUrl }],
      }))
    } catch {
      toast.error(tx('That photo could not be used. Please take it again.'))
    } finally {
      setStampingItemId(null)
    }
  }

  function handlePhotoRemoved(itemId: string, photoId: string) {
    const photo = itemDrafts[itemId]?.photos.find((p) => p.id === photoId)
    if (photo) {
      URL.revokeObjectURL(photo.previewUrl)
      previewUrls.current.delete(photo.previewUrl)
    }
    updateItemDraft(itemId, (draft) => ({ ...draft, photos: draft.photos.filter((p) => p.id !== photoId) }))
  }

  /** Uploads whatever hasn't been uploaded yet: items in parallel, one item's photos in order. */
  async function uploadChecklistDetails(reportId: string) {
    // allSettled, not all: a retry must not start while other photos are still uploading.
    const results = await Promise.allSettled(
      Object.entries(itemDrafts).map(async ([itemId, draft]) => {
        const photoFileIds: string[] = []
        for (const photo of draft.photos) {
          let fileId = uploadedPhotos.current.get(photo.id)
          if (!fileId) {
            fileId = await shiftReportService.uploadChecklistPhoto(photo.file, reportId)
            uploadedPhotos.current.set(photo.id, fileId)
          }
          photoFileIds.push(fileId)
        }
        return [itemId, { notes: draft.notes.trim(), photoFileIds }] as const
      }),
    )
    return Object.fromEntries(
      results.map((result) => {
        if (result.status === 'rejected') throw result.reason
        return result.value
      }),
    )
  }

  async function handleSubmit() {
    if (!canSubmit || (type !== 'opening' && type !== 'closing')) return
    setSubmitting(true)
    let checklistDetails: Awaited<ReturnType<typeof uploadChecklistDetails>>
    try {
      checklistDetails = await uploadChecklistDetails(`${outletId}__${date}__${type}`)
    } catch {
      toast.error(tx('A photo failed to upload, so the report was not submitted. Check the connection and submit again.'))
      setSubmitting(false)
      return
    }
    try {
      const { reportId } = await shiftReportService.submitShiftReport({
        reportType: type,
        shift: shift.trim(),
        outletId,
        foodPromo,
        beveragePromo,
        specialMenu,
        unavailableItems: unavailableRows.map(({ id: _id, ...row }) => row),
        limitedItems: limitedRows.map(({ id: _id, ...row }) => row),
        complaints: issueOf('complaints'),
        customerFeedback: issueOf('customerFeedback'),
        reviewRating: reviewRating === '' ? null : Number(reviewRating),
        reviewCount: reviewCount === '' ? null : Number(reviewCount),
        reviewKeyFeedback,
        managerIc,
        supervisorIc,
        floor: staffing.floor,
        bar: staffing.bar,
        kitchen: staffing.kitchen,
        steward: Number(steward) || 0,
        cashier,
        otherPositions,
        absent: issueOf('absent'),
        sickLeave: issueOf('sickLeave'),
        permission: issueOf('permission'),
        maintenance: issueOf('maintenance'),
        equipment: issueOf('equipment'),
        hygiene: issueOf('hygiene'),
        stock: issueOf('stock'),
        otherNotes,
        checklistStatuses: checklist,
        checklistDetails,
        priorities: priorities.map((p) => p.trim()).filter((p) => p !== ''),
        followUpRequired,
        picAcknowledgement,
      })
      toast.success(tx('Shift report submitted.'))
      navigate(`/operations/shift-reports/${reportId}`)
    } catch {
      toast.error(tx('Failed to submit. A report for this outlet and shift type may already exist today.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/operations/shift-reports')} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('New {type} Report', { type: REPORT_TYPE_LABELS[type] })}</h1>
          <p className="text-sm text-muted-foreground">
            {profile?.displayName} &middot; {formatReportDate(date)}
          </p>
        </div>
      </div>

      {/* §8 — what the opening shift left open. Read-only; the manager restates anything still outstanding below. */}
      {isClosing && openingReport && (
        <Card className="border-warning/40">
          <CardHeader>
            <CardTitle>{tx('Carried over from this morning')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {openingReport.unavailableItems.length > 0 && (
              <div>
                <p className="font-medium text-foreground">{tx('Unavailable products')}</p>
                <ul className="mt-1 flex flex-col gap-0.5 text-muted-foreground">
                  {openingReport.unavailableItems.map((item, i) => (
                    <li key={i}>
                      {UNAVAILABLE_CATEGORY_LABELS[item.category]} &middot; {item.product}
                      {item.actionRequired && ` — ${item.actionRequired}`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {flaggedIssues(openingReport).length > 0 && (
              <div>
                <p className="font-medium text-foreground">{tx('Issues flagged')}</p>
                <ul className="mt-1 flex flex-col gap-0.5 text-muted-foreground">
                  {flaggedIssues(openingReport).map((issue) => (
                    <li key={issue.label} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                      <span>
                        {issue.label}
                        {issue.details && ` — ${issue.details}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {openingReport.priorities.length > 0 && (
              <div>
                <p className="font-medium text-foreground">{tx('Priorities set for this shift')}</p>
                <ol className="mt-1 flex list-inside list-decimal flex-col gap-0.5 text-muted-foreground">
                  {openingReport.priorities.map((priority, i) => (
                    <li key={i}>{priority}</li>
                  ))}
                </ol>
              </div>
            )}
            {openingReport.unavailableItems.length === 0 &&
              flaggedIssues(openingReport).length === 0 &&
              openingReport.priorities.length === 0 && (
                <p className="text-muted-foreground">{tx('The opening report flagged nothing.')}</p>
              )}
          </CardContent>
        </Card>
      )}
      {isClosing && openingReport === null && (
        <p className="text-sm text-muted-foreground">
          {tx('No opening report was filed for {value} today.', { value: outletId ? outletName(outletId) : tx('this outlet') })}
        </p>
      )}

      {/* §1 Report Information */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Report Information')}</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srOutlet">{tx('Outlet *')}</Label>
            <Select
              id="srOutlet"
              value={outletId}
              disabled={hasPhotos || stampingItemId !== null}
              onChange={(e) => setOutletId(e.target.value)}
            >
              <option value="">{tx('Select an outlet…')}</option>
              {OUTLETS.map((outlet) => (
                <option key={outlet.id} value={outlet.id}>
                  {outlet.name}
                </option>
              ))}
            </Select>
            {hasPhotos && (
              <p className="text-xs text-muted-foreground">
                {tx('The checklist photos are stamped with this outlet. Remove them to change it.')}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srShift">{tx('Shift *')}</Label>
            <Input id="srShift" placeholder={tx('Morning / Mid / Night')} value={shift} onChange={(e) => setShift(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* §2 Sales & Promotion */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Sales & Promotion')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srFoodPromo">{tx('Food promo')}</Label>
            <Textarea id="srFoodPromo" value={foodPromo} onChange={(e) => setFoodPromo(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srBeveragePromo">{tx('Beverage promo')}</Label>
            <Textarea id="srBeveragePromo" value={beveragePromo} onChange={(e) => setBeveragePromo(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srSpecialMenu">{tx('Special menu')}</Label>
            <Textarea id="srSpecialMenu" value={specialMenu} onChange={(e) => setSpecialMenu(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* §3 Product Availability — the template's three N/A tables collapse into one categorised list. */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Product Availability')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium text-foreground">{tx('Not available')}</p>
            {unavailableRows.map((row) => (
              <div key={row.id} className="flex flex-col gap-2 rounded-md border border-border p-3">
                <div className="flex items-start gap-2">
                  <Select
                    aria-label={tx('Category')}
                    value={row.category}
                    onChange={(e) =>
                      setUnavailableRows((rows) =>
                        rows.map((r) => (r.id === row.id ? { ...r, category: e.target.value as UnavailableCategory } : r)),
                      )
                    }
                  >
                    {Object.entries(UNAVAILABLE_CATEGORY_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={tx('Remove product')}
                    onClick={() => setUnavailableRows((rows) => rows.filter((r) => r.id !== row.id))}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <Input
                  aria-label={tx('Product')}
                  placeholder={tx('Product')}
                  value={row.product}
                  onChange={(e) =>
                    setUnavailableRows((rows) => rows.map((r) => (r.id === row.id ? { ...r, product: e.target.value } : r)))
                  }
                />
                <Input
                  aria-label={tx('Reason / status')}
                  placeholder={tx('Reason / status')}
                  value={row.reason}
                  onChange={(e) =>
                    setUnavailableRows((rows) => rows.map((r) => (r.id === row.id ? { ...r, reason: e.target.value } : r)))
                  }
                />
                <Input
                  aria-label={tx('Action required')}
                  placeholder={isClosing ? tx('Action required for next shift') : tx('Action required')}
                  value={row.actionRequired}
                  onChange={(e) =>
                    setUnavailableRows((rows) => rows.map((r) => (r.id === row.id ? { ...r, actionRequired: e.target.value } : r)))
                  }
                />
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() =>
                setUnavailableRows((rows) => [
                  ...rows,
                  { id: newId('na'), category: 'food', product: '', reason: '', actionRequired: '' },
                ])
              }
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Add product')}
            </Button>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium text-foreground">{tx('Limited availability')}</p>
            {limitedRows.map((row) => (
              <div key={row.id} className="flex flex-col gap-2 rounded-md border border-border p-3">
                <div className="flex items-start gap-2">
                  <Input
                    aria-label={tx('Product')}
                    placeholder={tx('Product')}
                    value={row.product}
                    onChange={(e) =>
                      setLimitedRows((rows) => rows.map((r) => (r.id === row.id ? { ...r, product: e.target.value } : r)))
                    }
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={tx('Remove product')}
                    onClick={() => setLimitedRows((rows) => rows.filter((r) => r.id !== row.id))}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                <Input
                  aria-label={tx('Remaining quantity')}
                  type="number"
                  min={0}
                  placeholder={tx('Remaining qty')}
                  value={row.remainingQty === 0 ? '' : String(row.remainingQty)}
                  onChange={(e) =>
                    setLimitedRows((rows) =>
                      rows.map((r) => (r.id === row.id ? { ...r, remainingQty: Number(e.target.value) || 0 } : r)),
                    )
                  }
                />
                <Input
                  aria-label={tx('Action required')}
                  placeholder={isClosing ? tx('Action required for next shift') : tx('Action required')}
                  value={row.actionRequired}
                  onChange={(e) =>
                    setLimitedRows((rows) => rows.map((r) => (r.id === row.id ? { ...r, actionRequired: e.target.value } : r)))
                  }
                />
              </div>
            ))}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="self-start"
              onClick={() => setLimitedRows((rows) => [...rows, { id: newId('lim'), product: '', remainingQty: 0, actionRequired: '' }])}
            >
              <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Add product')}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* §4 Customer Feedback / Experience */}
      <Card>
        <CardHeader>
          <CardTitle>{isClosing ? tx('Customer Experience') : tx('Customer Feedback')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <IssueField id="srComplaints" label={tx('Complaints')} value={issueOf('complaints')} onChange={setIssue('complaints')} />
          <IssueField
            id="srCustomerFeedback"
            label={tx('Customer feedback')}
            value={issueOf('customerFeedback')}
            onChange={setIssue('customerFeedback')}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="srRating">{tx('Online review rating')}</Label>
              <Input
                id="srRating"
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={reviewRating}
                onChange={(e) => setReviewRating(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="srReviewCount">{tx('No. of reviews')}</Label>
              <Input id="srReviewCount" type="number" min={0} value={reviewCount} onChange={(e) => setReviewCount(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srReviewFeedback">{tx('Key feedback / mention')}</Label>
            <Textarea id="srReviewFeedback" value={reviewKeyFeedback} onChange={(e) => setReviewKeyFeedback(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* §5 Staffing & Attendance */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Staffing & Attendance')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {isClosing && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="srManagerIc">{tx('Manager IC')}</Label>
                <Input id="srManagerIc" value={managerIc} onChange={(e) => setManagerIc(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="srSupervisorIc">{tx('Supervisor IC')}</Label>
                <Input id="srSupervisorIc" value={supervisorIc} onChange={(e) => setSupervisorIc(e.target.value)} />
              </div>
            </div>
          )}

          {(['floor', 'bar', 'kitchen'] as const).map((dept) => (
            <StaffingBlock
              key={dept}
              title={dept === 'floor' ? tx('Floor') : dept === 'bar' ? tx('Bar') : tx('Kitchen')}
              idPrefix={`sr-${dept}`}
              value={staffing[dept]}
              showMidShift={isClosing}
              onChange={(next) => setStaffing((prev) => ({ ...prev, [dept]: next }))}
            >
              {dept === 'floor' && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="srCashier">{tx('Cashier')}</Label>
                  <Input id="srCashier" value={cashier} onChange={(e) => setCashier(e.target.value)} />
                </div>
              )}
              {dept === 'kitchen' && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="srSteward">{tx('Steward')}</Label>
                  <Input id="srSteward" type="number" min={0} value={steward} onChange={(e) => setSteward(e.target.value)} />
                </div>
              )}
            </StaffingBlock>
          ))}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srOtherPositions">{tx('Other positions')}</Label>
            <Input id="srOtherPositions" value={otherPositions} onChange={(e) => setOtherPositions(e.target.value)} />
          </div>

          <IssueField id="srAbsent" label={tx('Absent')} value={issueOf('absent')} onChange={setIssue('absent')} />
          <IssueField id="srSickLeave" label={tx('Sick leave')} value={issueOf('sickLeave')} onChange={setIssue('sickLeave')} />
          <IssueField id="srPermission" label={tx('Permission')} value={issueOf('permission')} onChange={setIssue('permission')} />
        </CardContent>
      </Card>

      {/* §6 Operational & Maintenance Issues */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Operational Issues')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <IssueField id="srMaintenance" label={tx('Maintenance')} value={issueOf('maintenance')} onChange={setIssue('maintenance')} />
          <IssueField id="srEquipment" label={tx('Equipment / facility')} value={issueOf('equipment')} onChange={setIssue('equipment')} />
          {isClosing && (
            <>
              <IssueField id="srHygiene" label={tx('Cleaning / hygiene')} value={issueOf('hygiene')} onChange={setIssue('hygiene')} />
              <IssueField id="srStock" label={tx('Stock / inventory')} value={issueOf('stock')} onChange={setIssue('stock')} />
            </>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="srOtherNotes">{tx('Other important information')}</Label>
            <Textarea id="srOtherNotes" value={otherNotes} onChange={(e) => setOtherNotes(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      {/* §7 Checklist — absorbed from the retired standalone Opening/Closing Checklists pages. */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('{value} Checklist', { value: isClosing ? tx('Closing') : tx('Opening') })}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!outletId && <p className="text-sm text-muted-foreground">{tx('Select an outlet above before taking photos.')}</p>}
          {checklistItems.map((item) => (
            <ChecklistItemField
              key={item.id}
              id={item.id}
              label={item.label}
              done={checklist[item.id] === true}
              draft={itemDrafts[item.id] ?? BLANK_ITEM_DRAFT}
              stamping={stampingItemId === item.id}
              cameraDisabled={!outletId || stampingItemId !== null || submitting}
              onToggle={() => setChecklist((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
              onNotesChange={(notes) => updateItemDraft(item.id, (draft) => ({ ...draft, notes }))}
              onPhotoTaken={(file) => void handlePhotoTaken(item.id, file)}
              onPhotoRemoved={(photoId) => handlePhotoRemoved(item.id, photoId)}
            />
          ))}
        </CardContent>
      </Card>

      {/* §7/§8 Handover */}
      <Card>
        <CardHeader>
          <CardTitle>{tx('Handover to Next Shift')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {priorities.map((priority, index) => (
            <div key={index} className="flex flex-col gap-1.5">
              <Label htmlFor={`srPriority${index}`}>
                {isClosing ? tx('Critical item') : tx('Priority')} {index + 1}
              </Label>
              <Input
                id={`srPriority${index}`}
                value={priority}
                onChange={(e) => setPriorities((prev) => prev.map((p, i) => (i === index ? e.target.value : p)))}
              />
            </div>
          ))}
          {isClosing && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="srFollowUp">{tx('Follow-up required')}</Label>
                <Textarea id="srFollowUp" value={followUpRequired} onChange={(e) => setFollowUpRequired(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="srAck">{tx('PIC acknowledgement')}</Label>
                <Input id="srAck" value={picAcknowledgement} onChange={(e) => setPicAcknowledgement(e.target.value)} />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2 pb-8">
        <Button type="button" variant="secondary" onClick={() => navigate('/operations/shift-reports')}>
          {tx('Cancel')}
        </Button>
        <Button type="button" disabled={!canSubmit} onClick={handleSubmit}>
          {submitting ? <Spinner className="h-4 w-4" /> : tx('Submit {type} Report', { type: REPORT_TYPE_LABELS[type] })}
        </Button>
      </div>
    </div>
  )
}
