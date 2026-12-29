import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Camera, ChevronRight, Plus } from 'lucide-react'
import { Button, Card, CardContent } from '@/components/ui'
import { EmptyState, ListSkeleton, LoadError, PermissionGuard } from '@/components/shared'
import { useLoadState } from '@/hooks'
import { PERMISSIONS } from '@/constants'
import { outletName } from '@/features/security/securityFormat'
import { tx, useLang } from '@/lib/i18n'
import { formatStampTime } from '@/utils'
import type { SecurityShiftReport } from '@/types'
import * as reportService from '../securityShiftReportService'
import { AREA_LABELS, SHIFT_LABELS, photoCount, vendorName } from '../securityShiftReportFormat'

/** security-shift-report.md §2: every guard's shift reports, newest first. */
export function SecurityShiftReportListPage() {
  useLang()
  const navigate = useNavigate()
  const [reports, setReports] = useState<SecurityShiftReport[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return reportService.subscribeToReports(setReports, fail)
  }, [attempt, fail])

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Shift Reports')}</h1>
          <p className="text-sm text-muted-foreground">{tx('What security saw on each shift, by outlet.')}</p>
        </div>
        <PermissionGuard permission={PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT}>
          <Button className="shrink-0" onClick={() => navigate('/security/shift-reports/new')}>
            <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tx('New report')}
          </Button>
        </PermissionGuard>
      </div>

      {failure ? (
        <LoadError failure={failure} onRetry={retry} />
      ) : reports === null ? (
        <ListSkeleton />
      ) : reports.length === 0 ? (
        <EmptyState
          title={tx('No shift reports yet')}
          description={tx('Reports filed by security during each shift appear here.')}
          action={
            <PermissionGuard permission={PERMISSIONS.SECURITY_SHIFT_REPORTS_SUBMIT}>
              <Button variant="secondary" onClick={() => navigate('/security/shift-reports/new')}>
                {tx('File a report')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : (
        <>
          {reports.map((report) => {
            const photos = photoCount(report)
            return (
              <Link key={report.id} to={`/security/shift-reports/${report.id}`}>
                <Card className="transition-colors duration-150 hover:border-primary/40">
                  <CardContent className="flex items-center gap-4 p-4">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div>
                        <p className="font-medium text-foreground">
                          {outletName(report.outletId)} &middot; {SHIFT_LABELS[report.shift]}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatStampTime(new Date(report.createdAt))}
                          {report.submittedByName && ` · ${report.submittedByName}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="min-w-0 break-words text-sm text-foreground">
                          {[
                            ...report.areas.map(({ area }) => AREA_LABELS[area]),
                            ...report.vendorVisits.map((visit) => tx('Vendor: {visit}', { visit: vendorName(visit) })),
                          ].join(', ')}
                        </p>
                        {photos > 0 && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                            {photos} {photos === 1 ? tx('photo') : tx('photos')}
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </CardContent>
                </Card>
              </Link>
            )
          })}
          {reports.length === reportService.LIST_LIMIT && (
            <p className="py-2 text-center text-xs text-muted-foreground">
              {tx('Showing the latest {value} reports.', { value: reportService.LIST_LIMIT })}
            </p>
          )}
        </>
      )}
    </div>
  )
}
