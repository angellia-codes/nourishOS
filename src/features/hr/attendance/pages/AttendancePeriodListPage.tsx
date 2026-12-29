import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLoadState } from '@/hooks'
import { CircleDashed, Upload } from 'lucide-react'
import { Button, StatusPill } from '@/components/ui'
import {
  EmptyState,
  LoadError,
  PermissionGuard,
  ReportTable,
  type ReportTableColumn,
  TableSkeleton,
} from '@/components/shared'
import { PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import * as attendanceService from '../attendanceService'
import { formatPeriod, PERIOD_STATUS_DISPLAY } from '../attendanceFormat'
import type { AttendancePeriod } from '@/types'

function buildColumns(onOpen: (periodId: string) => void): ReportTableColumn<AttendancePeriod>[] {
  return [
    { header: tx('Period'), value: (p) => formatPeriod(p.period) },
    { header: tx('Employees'), value: (p) => String(p.recordCount), align: 'right' },
    {
      header: tx('Status'),
      value: (p) => {
        const display = PERIOD_STATUS_DISPLAY[p.status]
        return display ? (
          <StatusPill tone={display.tone} icon={display.icon} label={display.label} />
        ) : (
          <StatusPill tone="neutral" icon={CircleDashed} label={p.status} />
        )
      },
    },
    {
      header: '',
      align: 'right',
      value: (p) => (
        <Button variant="ghost" size="sm" onClick={() => onOpen(p.id)}>
          {tx('Open::verb')}
        </Button>
      ),
    },
  ]
}

/**
 * attendance.md §7/§9 — the period register, and the module's landing page.
 * A month is a period, not a pile of rows: the period is what gets approved,
 * and its records only become readable when it does. Mirrors
 * PayrollBatchListPage.tsx.
 */
export function AttendancePeriodListPage() {
  const lang = useLang()
  const navigate = useNavigate()
  const [periods, setPeriods] = useState<AttendancePeriod[] | null>(null)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return attendanceService.subscribeToAttendancePeriods(setPeriods, fail)
  }, [attempt, fail])

  const columns = useMemo(() => buildColumns((periodId) => navigate(`/hr/attendance/periods/${periodId}`)), [navigate, lang])

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Attendance')}</h1>
          <p className="text-sm text-muted-foreground">
            {tx('One period per month. Records become readable once the period is approved.')}
          </p>
        </div>
        <PermissionGuard permission={PERMISSIONS.ATTENDANCE_IMPORT}>
          <Button onClick={() => navigate('/hr/attendance/import')}>
            <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
            {tx('Import')}
          </Button>
        </PermissionGuard>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx('Attendance is limited to HR Manager, Finance, GM, Director, Super Admin, and department heads for their own outlet.')}
        />
      ) : periods === null ? (
        <TableSkeleton />
      ) : periods.length === 0 ? (
        <EmptyState
          title={tx('No attendance periods yet')}
          description={tx("Import a month's CSV to create the first period.")}
          action={
            <PermissionGuard permission={PERMISSIONS.ATTENDANCE_IMPORT}>
              <Button variant="secondary" onClick={() => navigate('/hr/attendance/import')}>
                {tx('Import attendance')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : (
        <ReportTable columns={columns} rows={periods} rowKey={(p) => p.id} />
      )}
    </div>
  )
}
