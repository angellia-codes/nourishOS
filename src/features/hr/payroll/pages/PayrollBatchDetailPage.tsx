import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CircleDashed, Send } from 'lucide-react'
import { Button, Card, CardContent, CardHeader, CardTitle, StatusPill } from '@/components/ui'
import {
  DetailSkeleton,
  EmptyState,
  LoadError,
  PermissionGuard,
  ReportTable,
  type ReportTableColumn,
} from '@/components/shared'
import { OUTLETS, PERMISSIONS } from '@/constants'
import { tx, useLang } from '@/lib/i18n'
import { formatCurrency } from '@/utils'
import { useLoadState, useToast } from '@/hooks'
import * as payrollService from '../payrollService'
import { formatPeriod } from '../payslipFormat'
import { BATCH_STATUS_DISPLAY } from './PayrollBatchListPage'
import { ValidationIssueList } from '../components/import'
import type { PayrollBatch, Payslip } from '@/types'

const OUTLET_NAMES: Record<string, string> = Object.fromEntries(OUTLETS.map((o) => [o.id, o.name]))

/**
 * One batch — payroll-components-payslip-design.md §9.
 *
 * Before approval this is the whole view of the month: the batch totals and
 * its reconciliation warnings. The payslip list only populates once the batch
 * is approved, because `firestore.rules` denies an unissued payslip outright
 * — an empty list here is the access rule working, not a missing read.
 */
export function PayrollBatchDetailPage() {
  useLang()
  const { batchId = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()

  const [batch, setBatch] = useState<PayrollBatch | null | undefined>(undefined)
  const [payslips, setPayslips] = useState<Payslip[]>([])
  const [submitting, setSubmitting] = useState(false)
  const { failure, attempt, fail, retry } = useLoadState()

  useEffect(() => {
    if (!batchId) return
    return payrollService.subscribeToPayrollBatch(batchId, setBatch, fail)
  }, [batchId, attempt, fail])

  useEffect(() => {
    if (!batchId) return
    return payrollService.subscribeToBatchPayslips(batchId, setPayslips, () => setPayslips([]))
  }, [batchId])

  async function handleSubmit() {
    if (submitting) return
    setSubmitting(true)
    try {
      await payrollService.submitPayrollBatch(batchId)
      toast.success(tx('Submitted for approval. Finance reviews it first.'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tx('Could not submit the batch.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (failure) return <LoadError failure={failure} onRetry={retry} className="max-w-5xl" />

  if (batch === undefined) return <DetailSkeleton className="max-w-5xl" />

  if (batch === null) {
    return (
      <div className="mx-auto max-w-3xl">
        <EmptyState title={tx('Batch not found')} description={tx('It may have been removed, or you may not have access.')} />
      </div>
    )
  }

  const canSubmit = batch.status === 'draft' || batch.status === 'rejected'
  const issued = batch.status === 'approved' || batch.status === 'completed'

  const columns: ReportTableColumn<Payslip>[] = [
    { header: tx('Employee'), value: (p) => p.employeeNumber },
    { header: tx('Name'), value: (p) => p.fullName },
    { header: tx('Outlet'), value: (p) => p.outletName },
    { header: tx('Take home pay'), value: (p) => formatCurrency(p.takeHomePay), align: 'right' },
    {
      header: '',
      align: 'right',
      value: (p) => (
        <Button variant="ghost" size="sm" onClick={() => navigate(`/hr/payroll/payslips/${p.id}`)}>
          {p.supersededByPayslipId ? tx('View (superseded)') : tx('View slip')}
        </Button>
      ),
    },
  ]

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button type="button" variant="ghost" size="sm" onClick={() => navigate('/hr/payroll')} aria-label={tx('Back')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-foreground">{formatPeriod(batch.period)}</h1>
            <p className="text-sm text-muted-foreground">
              {tx('{value} · {rowCount} employee(s) · {sourceFileName}', { value: batch.outletId ? (OUTLET_NAMES[batch.outletId] ?? batch.outletId) : tx('All outlets'), rowCount: batch.rowCount, sourceFileName: batch.sourceFileName })}
            </p>
          </div>
        </div>
        {canSubmit && (
          <PermissionGuard permission={PERMISSIONS.PAYROLL_IMPORT}>
            <Button onClick={handleSubmit} loading={submitting}>
              <Send className="mr-1.5 h-4 w-4" aria-hidden="true" />
              {tx('Submit for approval')}
            </Button>
          </PermissionGuard>
        )}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle>{tx('Totals')}</CardTitle>
          {(() => {
            const display = BATCH_STATUS_DISPLAY[batch.status]
            return display ? (
              <StatusPill tone={display.tone} icon={display.icon} label={display.label} />
            ) : (
              <StatusPill tone="neutral" icon={CircleDashed} label={batch.status} />
            )
          })()}
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-2 gap-4 text-sm lg:grid-cols-4">
            <Figure label={tx('Total income')} value={formatCurrency(batch.totals.totalIncome)} />
            <Figure label={tx('Total deduction')} value={formatCurrency(batch.totals.totalDeduction)} />
            <Figure label={tx('Take home pay')} value={formatCurrency(batch.totals.totalTakeHomePay)} />
            <Figure label={tx('Employer contributions')} value={formatCurrency(batch.totals.totalEmployerCost)} />
          </dl>
          {/* §3/§4.4 — the first two figures include the mirror on both sides by
              design. Saying so here stops anyone reconciling them against a
              cost report and concluding one of the two is broken. */}
          <p className="mt-3 text-xs text-muted-foreground">
            {tx('Income and deduction totals each include {totalEmployerCost} of employer contributions, which appear on both sides of the slip and net to zero. Take home pay is unaffected.', { totalEmployerCost: formatCurrency(batch.totals.totalEmployerCost) })}
          </p>
        </CardContent>
      </Card>

      {batch.reconciliation.overriddenRows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Statutory overrides')}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {tx('{value} bypassed the statutory recompute with a recorded reason.', { value: batch.reconciliation.overriddenRows.join(', ') })}
            </p>
          </CardContent>
        </Card>
      )}

      {batch.reconciliation.warnings.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{tx('Warnings from import')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ValidationIssueList issues={batch.reconciliation.warnings} severity="warning" />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{tx('Payslips')}</CardTitle>
        </CardHeader>
        <CardContent>
          {payslips.length === 0 ? (
            <EmptyState
              title={issued ? tx('No payslips') : tx('Payslips are not readable yet')}
              description={
                issued
                  ? tx('This batch is approved but holds no payslips.')
                  : tx('The payslips exist but stay sealed until the batch is approved — that is what the approval authorises.')
              }
            />
          ) : (
            <ReportTable columns={columns} rows={payslips} rowKey={(p) => p.id} />
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-mono text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  )
}
