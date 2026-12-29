import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, CircleDashed, Clock, Send, Settings2, SlidersHorizontal, Upload, XCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useLoadState } from '@/hooks'
import { Button, Select, StatusPill, type StatusTone } from '@/components/ui'
import {
  EmptyState,
  LoadError,
  PermissionGuard,
  ReportTable,
  type ReportTableColumn,
  TableSkeleton,
} from '@/components/shared'
import { OUTLETS, PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { formatCurrency } from '@/utils'
import * as payrollService from '../payrollService'
import { formatPeriod } from '../payslipFormat'
import type { PayrollBatch, PayrollBatchStatus } from '@/types'

const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

/**
 * Each module owns its own status → {tone, icon, label} mapping; StatusPill
 * stays generic. Never colour alone — the icon carries the same meaning.
 */
export const BATCH_STATUS_DISPLAY: Record<PayrollBatchStatus, { tone: StatusTone; icon: LucideIcon; label: string }> = {
  draft: { tone: 'draft', icon: CircleDashed, get label() { return tx('Draft') } },
  submitted: { tone: 'info', icon: Send, get label() { return tx('Submitted') } },
  pendingApproval: { tone: 'warning', icon: Clock, get label() { return tx('Pending approval') } },
  approved: { tone: 'success', icon: CheckCircle2, get label() { return tx('Approved') } },
  rejected: { tone: 'error', icon: XCircle, get label() { return tx('Rejected') } },
  completed: { tone: 'closed', icon: CheckCircle2, get label() { return tx('Completed') } },
}

function buildColumns(onOpen: (batchId: string) => void): ReportTableColumn<PayrollBatch>[] {
  return [
    { header: tx('Period'), value: (b) => formatPeriod(b.period) },
    { header: tx('Outlet'), value: (b) => (b.outletId ? (OUTLET_NAMES[b.outletId] ?? b.outletId) : tx('All outlets')) },
    { header: tx('Employees'), value: (b) => String(b.rowCount), align: 'right' },
    { header: tx('Take home pay'), value: (b) => formatCurrency(b.totals.totalTakeHomePay), align: 'right' },
    { header: tx('Employer cost'), value: (b) => formatCurrency(b.totals.totalEmployerCost), align: 'right' },
    {
      header: tx('Status'),
      value: (b) => {
        const display = BATCH_STATUS_DISPLAY[b.status]
        return display ? (
          <StatusPill tone={display.tone} icon={display.icon} label={display.label} />
        ) : (
          <StatusPill tone="neutral" icon={CircleDashed} label={b.status} />
        )
      },
    },
    {
      header: '',
      align: 'right',
      value: (b) => (
        <Button variant="ghost" size="sm" onClick={() => onOpen(b.id)}>
          {tx('Open::verb')}
        </Button>
      ),
    },
  ]
}

/**
 * payroll-components-payslip-design.md §9 — the batch register, and the
 * module's landing page.
 *
 * A month is a batch, not a pile of rows: the batch is what gets approved, and
 * its payslips only become readable when it does. Individual payslips are
 * reached through the batch rather than listed here.
 */
export function PayrollBatchListPage() {
  const lang = useLang()
  const navigate = useNavigate()
  const [batches, setBatches] = useState<PayrollBatch[] | null>(null)
  const [periodFilter, setPeriodFilter] = useState('')
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    return payrollService.subscribeToPayrollBatches(setBatches, fail)
  }, [attempt, fail])

  const periods = useMemo(
    () =>
      Array.from(new Set((batches ?? []).map((b) => b.period)))
        .sort()
        .reverse(),
    [batches],
  )

  const rows = useMemo(
    () => (batches ?? []).filter((b) => !periodFilter || b.period === periodFilter),
    [batches, periodFilter],
  )

  const columns = useMemo(() => buildColumns((batchId) => navigate(`/hr/payroll/batches/${batchId}`)), [navigate, lang])

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">{tx('Payroll')}</h1>
          <p className="text-sm text-muted-foreground">
            {tx('One batch per period. Payslips become readable once the batch is approved.')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <PermissionGuard permission={PERMISSIONS.PAYROLL_MANAGE_COMPONENTS}>
            <Button variant="secondary" onClick={() => navigate('/hr/payroll/components')}>
              <SlidersHorizontal className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Components')}
            </Button>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.PAYROLL_IMPORT}>
            <Button onClick={() => navigate('/hr/payroll/import')}>
              <Upload className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Import')}
            </Button>
          </PermissionGuard>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value)}
          aria-label={tx('Filter by period')}
          className="max-w-xs"
        >
          <option value="">{tx('All periods')}</option>
          {periods.map((period) => (
            <option key={period} value={period}>
              {formatPeriod(period)}
            </option>
          ))}
        </Select>
        <Button variant="ghost" size="sm" onClick={() => navigate('/hr/payroll/revenue')}>
          {tx('Monthly revenue')}
        </Button>
      </div>

      {failure ? (
        <LoadError
          failure={failure}
          onRetry={retry}
          deniedText={tx('Payroll is limited to HR Manager, Finance, GM, Director and Super Admin.')}
        />
      ) : batches === null ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState
          title={tx('No payroll batches yet')}
          description={tx("Import a month's CSV to create the first batch.")}
          action={
            <PermissionGuard permission={PERMISSIONS.PAYROLL_IMPORT}>
              <Button variant="secondary" onClick={() => navigate('/hr/payroll/import')}>
                {tx('Import payroll')}
              </Button>
            </PermissionGuard>
          }
        />
      ) : (
        <ReportTable columns={columns} rows={rows} rowKey={(b) => b.id} />
      )}
    </div>
  )
}
