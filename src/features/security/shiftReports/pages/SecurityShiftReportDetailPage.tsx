import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import { DetailSkeleton, EmptyState, LoadError, StoredPhoto } from '@/components/shared'
import { useLoadState } from '@/hooks'
import { ROLE_LABELS } from '@/constants'
import { EXTINGUISHER_TYPE_LABELS } from '@/features/security/fireExtinguishers/fireExtinguisherFormat'
import { outletName } from '@/features/security/securityFormat'
import { tx, useLang } from '@/lib/i18n'
import { formatStampTime } from '@/utils'
import type { SecurityReportSection, SecurityShiftReport } from '@/types'
import * as reportService from '../securityShiftReportService'
import { AREA_LABELS, SHIFT_LABELS, vendorName } from '../securityShiftReportFormat'

/** One part's photos and notes. `heading` is left out where the card title already says it. */
function Section({ label, heading, section }: { label: string; heading?: boolean; section: SecurityReportSection }) {
  useLang()
  const empty = !section.notes && section.photos.length === 0
  return (
    <div className="flex flex-col gap-2">
      {heading && <p className="text-sm font-medium text-foreground">{label}</p>}
      {section.photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {section.photos.map((photo, index) => (
            <StoredPhoto key={photo.fileId} storagePath={photo.storagePath} alt={tx('{label}, photo {value}', { label, value: index + 1 })} />
          ))}
        </div>
      )}
      {section.notes && <p className="whitespace-pre-wrap break-words text-sm text-foreground">{section.notes}</p>}
      {empty && <p className="text-sm text-muted-foreground">{tx('Nothing recorded.')}</p>}
    </div>
  )
}

/** security-shift-report.md §2: read-only view of one filed report. */
export function SecurityShiftReportDetailPage() {
  useLang()
  const { reportId } = useParams<{ reportId: string }>()
  const navigate = useNavigate()
  const [report, setReport] = useState<SecurityShiftReport | null | undefined>(undefined)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!reportId) return
    let cancelled = false
    reportService.getReport(reportId).then(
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
    return <EmptyState title={tx('Report not found')} description={tx('It may have been removed, or the link is wrong.')} />
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 pb-8">
      <div className="flex items-center gap-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/security/shift-reports')} aria-label={tx('Back')}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">
            {tx('{outletId} · {shift} shift', { outletId: outletName(report.outletId), shift: SHIFT_LABELS[report.shift] })}
          </h1>
          <p className="text-sm text-muted-foreground">
            {formatStampTime(new Date(report.createdAt))} &middot; {report.submittedByName ?? tx('Unknown')},{' '}
            {ROLE_LABELS[report.submittedByRoleId] ?? report.submittedByRoleId}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Area situation')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {report.areas.map((row) => (
            <Section key={row.area} heading label={AREA_LABELS[row.area]} section={row} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Vendor / supplier assist')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {report.vendorVisits.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx('No vendor recorded on this shift.')}</p>
          ) : (
            report.vendorVisits.map((row, index) => (
              <Section key={index} heading label={vendorName(row)} section={row} />
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Fire extinguisher condition')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {report.fireExtinguishers.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx('No fire extinguisher checked on this shift.')}</p>
          ) : (
            report.fireExtinguishers.map((row, index) => (
              <Section key={index} heading label={EXTINGUISHER_TYPE_LABELS[row.extinguisherType]} section={row} />
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tx('Employee check')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Section label={tx('Employee check')} section={report.employeeCheck} />
        </CardContent>
      </Card>
    </div>
  )
}
