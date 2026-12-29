import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Check, Circle } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { useLoadState } from '@/hooks'
import { DetailSkeleton, EmptyState, LoadError, StoredPhoto } from '@/components/shared'
import { checklistItemsFor } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import * as shiftReportService from '../shiftReportService'
import {
  REPORT_TYPE_LABELS,
  UNAVAILABLE_CATEGORY_LABELS,
  flaggedIssues,
  formatReportDate,
  outletName,
} from '../shiftReportFormat'
import type { DeptStaffing, ShiftReport } from '@/types'

function Field({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap text-sm text-foreground">{value}</p>
    </div>
  )
}

function StaffingLine({
  label,
  value,
  showMidShift,
  extra,
}: {
  label: string
  value: DeptStaffing
  showMidShift: boolean
  extra?: string
}) {
  useLang()
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
      <span className="font-medium text-foreground">{label}</span>
      <span className="text-muted-foreground">
        {tx('PIC {pic} · {regularStaff} regular · {dailyWorker} daily{value}{value2}', { pic: value.pic || '—', regularStaff: value.regularStaff, dailyWorker: value.dailyWorker, value: showMidShift && ` ${tx('· {midShift} mid-shift', { midShift: value.midShift })}`, value2: extra && ` · ${extra}` })}
      </span>
    </div>
  )
}

/** opening_closing_shift_report_template.md — read-only view of one filed report. */
export function ShiftReportDetailPage() {
  useLang()
  const { reportId } = useParams<{ reportId: string }>()
  const navigate = useNavigate()
  const [report, setReport] = useState<ShiftReport | null | undefined>(undefined)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!reportId) return
    let cancelled = false
    shiftReportService.getShiftReportById(reportId).then(
      (row) => {
        if (!cancelled) setReport(row)
      },
      (error) => {
        if (!cancelled) fail(error)
      },
    )
    return () => {
      cancelled = true
    }
  }, [reportId, attempt, fail])

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-2xl" />
  if (report === undefined) return <DetailSkeleton className="max-w-2xl" cards={4} />
  if (report === null) {
    return <EmptyState title={tx('Report not found')} description={tx('It may have been removed, or you may not have access to it.')} />
  }

  const isClosing = report.reportType === 'closing'
  const issues = flaggedIssues(report)
  const checklistItems = checklistItemsFor(report.reportType)

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/operations/shift-reports')} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('{reportType} Report', { reportType: REPORT_TYPE_LABELS[report.reportType] })}</h1>
          <p className="text-sm text-muted-foreground">
            {outletName(report.outletId)} &middot; {report.shift} &middot; {formatReportDate(report.date)}
          </p>
        </div>
      </div>

      {(report.foodPromo || report.beveragePromo || report.specialMenu) && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Sales & Promotion')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Field label={tx('Food promo')} value={report.foodPromo} />
            <Field label={tx('Beverage promo')} value={report.beveragePromo} />
            <Field label={tx('Special menu')} value={report.specialMenu} />
          </CardContent>
        </Card>
      )}

      {(report.unavailableItems.length > 0 || report.limitedItems.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Product Availability')}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            {report.unavailableItems.map((item, i) => (
              <div key={`na-${i}`}>
                <p className="font-medium text-foreground">
                  {UNAVAILABLE_CATEGORY_LABELS[item.category]} &middot; {item.product}
                </p>
                <p className="text-muted-foreground">
                  {item.reason || '—'}
                  {item.actionRequired && ` → ${item.actionRequired}`}
                </p>
              </div>
            ))}
            {report.limitedItems.map((item, i) => (
              <div key={`lim-${i}`}>
                <p className="font-medium text-foreground">
                  {tx('Limited · {product} ({remainingQty} left)', { product: item.product, remainingQty: item.remainingQty })}
                </p>
                {item.actionRequired && <p className="text-muted-foreground">{item.actionRequired}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{tx('Staffing & Attendance')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {isClosing && (
            <>
              <Field label={tx('Manager IC')} value={report.managerIc} />
              <Field label={tx('Supervisor IC')} value={report.supervisorIc} />
            </>
          )}
          <StaffingLine
            label={tx('Floor')}
            value={report.floor}
            showMidShift={isClosing}
            extra={`Cashier ${report.cashier || '—'}`}
          />
          <StaffingLine label={tx('Bar')} value={report.bar} showMidShift={isClosing} />
          <StaffingLine
            label={tx('Kitchen')}
            value={report.kitchen}
            showMidShift={isClosing}
            extra={`Steward ${report.steward}`}
          />
          <Field label={tx('Other positions')} value={report.otherPositions} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Flagged Issues')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {issues.length === 0 ? (
            <p className="text-muted-foreground">{tx('Nothing flagged on this shift.')}</p>
          ) : (
            issues.map((issue) => (
              <div key={issue.label} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                <span className="text-foreground">
                  {issue.label}
                  {issue.details && <span className="text-muted-foreground"> — {issue.details}</span>}
                </span>
              </div>
            ))
          )}
          <Field label={tx('Other information')} value={report.otherNotes} />
          {(report.reviewRating !== null || report.reviewCount !== null || report.reviewKeyFeedback) && (
            <p className="text-muted-foreground">
              {tx('Online reviews: {reviewRating}★ across {reviewCount} review(s){value}', { reviewRating: report.reviewRating ?? '—', reviewCount: report.reviewCount ?? '—', value: report.reviewKeyFeedback && ` — ${report.reviewKeyFeedback}` })}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('{value} Checklist', { value: isClosing ? tx('Closing') : tx('Opening') })}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 p-2">
          {checklistItems.map((item) => {
            const done = report.checklistStatuses?.[item.id] === true
            const detail = report.checklistDetails?.[item.id]
            return (
              <div key={item.id} className="flex flex-col gap-2 p-2 text-sm">
                <div className="flex items-center gap-3">
                {done ? (
                  <Check className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                )}
                <span className={done ? 'text-muted-foreground line-through' : 'text-foreground'}>{item.label}</span>
                </div>
                {detail?.notes && <p className="whitespace-pre-wrap pl-7 text-foreground">{detail.notes}</p>}
                {detail && detail.photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 pl-7">
                    {detail.photos.map((photo, index) => (
                      <StoredPhoto
                        key={photo.fileId}
                        storagePath={photo.storagePath}
                        alt={tx('{label}, photo {value}', { label: item.label, value: index + 1 })}
                      />
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Handover')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          {report.priorities.length === 0 ? (
            <p className="text-muted-foreground">{tx('No priorities recorded.')}</p>
          ) : (
            <ol className="flex list-inside list-decimal flex-col gap-0.5 text-foreground">
              {report.priorities.map((priority, i) => (
                <li key={i}>{priority}</li>
              ))}
            </ol>
          )}
          <Field label={tx('Follow-up required')} value={report.followUpRequired} />
          <Field label={tx('PIC acknowledgement')} value={report.picAcknowledgement} />
        </CardContent>
      </Card>
    </div>
  )
}
